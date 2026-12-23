# -*- coding: utf-8 -*-
u"""HLÁŠENÍ PROVOZU — POČTY NÁSTROJŮ ve workeru (v34, 23. 12. 2026) — V8 nad falešnou D1.
  • POST /alive s polem nastroje → řádky alive_tools (den, zařízení, klíč, počet), nesmysly zahodí,
  • bez pole nastroje se chová jako dřív (jen řádek alive),
  • /owner/grafy nese zarizeniNastroje, /owner/zarizeni u zařízení jeho nejčastější nástroje,
  • /health v >= 34.
Spuštění:  python scripts/test_alive_nastroje_worker.py
"""
import io
import json
import os
import sys
try:
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
except Exception:
    pass
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'scripts'))
import test_prodej_worker as H  # noqa: E402

OWN = {'X-Owner-Key': 'klic-vlastnika-aspon-24-znaku-dlouhy'}


def main():
    src = io.open(H.W, encoding='utf-8').read().replace('export default {', 'globalThis.WORKER = {')
    r = H.MiniRacer()
    r.eval(H.SHIM)
    # batch ve falešné D1 nic nespouští — tady ať každý příkaz proběhne (a zaloguje se)
    r.eval('DB.batch = function (arr) { return Promise.all(arr.map(function (s) { return s.run(); })); };')
    r.eval(src)
    vys = []

    def ok(jm, cond, det=''):
        vys.append(bool(cond))
        print(('  OK    ' if cond else '  CHYBA ') + jm + (('  -> ' + str(det)[:300]) if det != '' else ''))

    def call(method, path, body=None, headers=None):
        r.eval('CALL(%s, %s, %s, %s, ENV())' % (json.dumps(method), json.dumps(path), json.dumps(body), json.dumps(headers or {})))
        out = r.eval('JSON.stringify(OUT)')
        return json.loads(out) if out else None

    def log():
        return json.loads(r.eval('JSON.stringify(LOG)'))

    def rule(regex, js_fn):
        r.eval('DB.on(%s, %s)' % (regex, js_fn))

    def base():
        r.eval('DB.reset()')
        rule('/SELECT n, until FROM guard/', 'function(){ return { first: null }; }')

    def nastroje_ins():
        return [l for l in log() if (l.get('sql') or '').startswith('INSERT INTO alive_tools')]

    base()
    h = call('GET', '/health')
    ok('H1 /health v >= 34 a aliveTools:true', (h['data'].get('v') or 0) >= 34 and h['data'].get('aliveTools') is True, h['data'].get('v'))

    DEV = 'zabcdef1234567'
    base()
    a1 = call('POST', '/alive', {'dev': DEV, 'ver': 'v440', 'tarif': 'pro', 'lang': 'cs', 'os': 'Android 15',
                                 'nastroje': {'pocasi': 3, 'jr:mapa': 2, '<script>': 5, 'katastr': 0, 'vzorce': 'x', 'vytyc': 5000}})
    v = nastroje_ins()
    klice = sorted(x['args'][2] for x in v)
    ok('A1 /alive 200 a vrátí, kolik klíčů uložil', a1['status'] == 200 and a1['data'].get('nastroje') == 3, a1)
    ok('A2 uloží jen platné klíče s kladným počtem', klice == ['jr:mapa', 'pocasi', 'vytyc'], klice)
    ok('A3 počet je oříznutý na 999 a řádek je den + zařízení + klíč',
       all(x['args'][1] == DEV and len(x['args'][0]) == 10 for x in v) and [x['args'][3] for x in v if x['args'][2] == 'vytyc'] == [999], v)
    ok('A4 tabulka alive_tools se zakládá sama', any('CREATE TABLE IF NOT EXISTS alive_tools' in (l.get('sql') or '') for l in log()))
    ok('A5 řádek alive se zapisuje dál (verze, tarif)', any((l.get('sql') or '').startswith('INSERT INTO alive(') and 'v440' in l['args'] for l in log()))

    base()
    a6 = call('POST', '/alive', {'dev': DEV, 'ver': 'v439', 'tarif': 'zaklad'})
    ok('A6 starší appka bez pole nastroje: 200 a nic do alive_tools', a6['status'] == 200 and not nastroje_ins(), a6)
    base()
    a7 = call('POST', '/alive', {'dev': DEV, 'nastroje': ['pocasi']})
    ok('A7 pole místo objektu se ignoruje', a7['status'] == 200 and not nastroje_ins(), a7)

    base()
    rule('/FROM alive_tools WHERE day>=\\? GROUP BY k /', "function(){ return { all: [{k:'pocasi', lidi: 7, n: 40}, {k:'jr:mapa', lidi: 3, n: 9}] }; }")
    g = call('GET', '/owner/grafy?dni=30', headers=OWN)
    ok('G1 /owner/grafy nese zarizeniNastroje (zařízení a otevření)', g['status'] == 200 and g['data'].get('zarizeniNastroje') == [{'k': 'pocasi', 'lidi': 7, 'n': 40}, {'k': 'jr:mapa', 'lidi': 3, 'n': 9}], g['data'].get('zarizeniNastroje'))

    base()
    rule('/SELECT dev, MAX\\(ts\\) AS ts, COUNT/', "function(){ return { all: [{dev:'%s', ts: 1, dni: 2, prvni:'2026-12-20'}] }; }" % DEV)
    rule('/SELECT dev, k, SUM\\(n\\) AS n FROM alive_tools/', "function(){ return { all: [{dev:'%s', k:'a', n:1},{dev:'%s', k:'b', n:9},{dev:'%s', k:'c', n:5},{dev:'%s', k:'d', n:4},{dev:'%s', k:'e', n:3},{dev:'%s', k:'f', n:2}] }; }" % ((DEV,) * 6))
    z = call('GET', '/owner/zarizeni?dni=30', headers=OWN)
    zz = (z['data'].get('zarizeni') or [{}])[0]
    ok('Z1 /owner/zarizeni: u zařízení 5 nejčastějších nástrojů, seřazeno', [x['k'] for x in zz.get('nastroje', [])] == ['b', 'c', 'd', 'e', 'f'], zz)

    base()
    g2 = call('GET', '/owner/grafy?dni=30', headers={})
    ok('Z2 grafy bez klíče vlastníka nejdou', g2['status'] in (401, 403), g2['status'])

    n = len(vys); bad = n - sum(vys)
    print('\n%d/%d OK' % (n - bad, n))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
