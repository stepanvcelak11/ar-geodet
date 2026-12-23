# -*- coding: utf-8 -*-
u"""STAV ÚŘEDNÍCH BODŮ OD UŽIVATELŮ ve workeru (v35, 23. 12. 2026, js/hledani-bodu.js) — V8 nad falešnou D1.
  • POST /body/stav: platný klíč a stav uloží (jeden řádek na bod a zařízení), poznámka očištěná,
    s:null hlášení smaže, nesmysly 400, brzda na IP,
  • GET /body/stav?k=: počty ok / nenalezen / zničen, poslední stav, max 3 poznámky,
  • /health v >= 35 a bodStav:true.
Spuštění:  python scripts/test_bod_stav_worker.py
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

K = 'PBPP:1047:50.0755:14.4378'
DEV = 'zabcdef1234567'


def main():
    src = io.open(H.W, encoding='utf-8').read().replace('export default {', 'globalThis.WORKER = {')
    r = H.MiniRacer()
    r.eval(H.SHIM)
    r.eval(src)
    vys = []

    def ok(jm, cond, det=''):
        vys.append(bool(cond))
        print(('  OK    ' if cond else '  CHYBA ') + jm + (('  -> ' + str(det)[:300]) if det != '' else ''))

    def call(method, path, body=None):
        r.eval('CALL(%s, %s, %s, {}, ENV())' % (json.dumps(method), json.dumps(path), json.dumps(body)))
        out = r.eval('JSON.stringify(OUT)')
        return json.loads(out) if out else None

    def log():
        return json.loads(r.eval('JSON.stringify(LOG)'))

    def base(guard=None, rows=None):
        r.eval('DB.reset()')
        r.eval("DB.on(/SELECT n, until FROM guard/, function(){ return { first: %s }; })" % json.dumps(guard))
        r.eval("DB.on(/FROM bod_stav WHERE k IN/, function(){ return { all: %s }; })" % json.dumps(rows or []))

    def sql(prefix):
        return [l for l in log() if (l.get('sql') or '').startswith(prefix)]

    base()
    h = call('GET', '/health')
    ok('H1 /health v >= 35 a bodStav:true', (h['data'].get('v') or 0) >= 35 and h['data'].get('bodStav') is True, h['data'].get('v'))

    base()
    a1 = call('POST', '/body/stav', {'dev': DEV, 'k': K, 's': 'znicen', 'pozn': 'pod <b>autem</b>\n zarostlé' + 'x' * 200})
    ins = sql('INSERT INTO bod_stav')
    ok('A1 platné hlášení 200 a jeden INSERT … ON CONFLICT(k,dev)', a1['status'] == 200 and len(ins) == 1 and 'ON CONFLICT(k,dev)' in ins[0]['sql'], a1)
    a = ins[0]['args'] if ins else []
    ok('A2 uloží klíč, zařízení a stav; poznámka bez < > a zalomení, max 140 znaků',
       a[:3] == [K, DEV, 'znicen'] and '<' not in a[3] and '\n' not in a[3] and len(a[3]) <= 140, a)
    ok('A3 tabulka bod_stav se zakládá sama', any('CREATE TABLE IF NOT EXISTS bod_stav' in (l.get('sql') or '') for l in log()))
    base()
    a4 = call('POST', '/body/stav', {'dev': DEV, 'k': K, 's': None})
    ok('A4 s:null hlášení zařízení smaže', a4['status'] == 200 and len(sql('DELETE FROM bod_stav')) == 1 and not sql('INSERT INTO bod_stav'), a4)
    base()
    bad = [call('POST', '/body/stav', b)['status'] for b in (
        {'dev': 'x', 'k': K, 's': 'ok'}, {'dev': DEV, 'k': 'CUSTOM:moje', 's': 'ok'}, {'dev': DEV, 'k': K, 's': 'nevim'},
        {'dev': DEV, 'k': 'PBPP:1047:50.07:14.43', 's': 'ok'})]
    ok('A5 špatné zařízení, klíč bez polohy, neznámý stav → 400, nic se neuloží', bad == [400, 400, 400, 400] and not sql('INSERT INTO bod_stav'), bad)
    base(guard={'n': 200, 'until': 9e15})
    a6 = call('POST', '/body/stav', {'dev': DEV, 'k': K, 's': 'ok'})
    ok('A6 brzda na IP → 429', a6['status'] == 429 and not sql('INSERT INTO bod_stav'), a6)

    base(rows=[{'k': K, 's': 'ok', 'pozn': 'u plotu', 'ts': 300}, {'k': K, 's': 'znicen', 'pozn': None, 'ts': 200},
               {'k': K, 's': 'ok', 'pozn': 'a', 'ts': 100}, {'k': K, 's': 'ok', 'pozn': 'b', 'ts': 50}, {'k': K, 's': 'nenalezen', 'pozn': 'c', 'ts': 40}])
    g = call('GET', '/body/stav?k=' + K + ',spatny,CUSTOM:x')
    s = (g['data'].get('stavy') or {}).get(K) or {}
    ok('G1 počty podle stavu', s.get('ok') == 3 and s.get('znicen') == 1 and s.get('nenalezen') == 1, s)
    ok('G2 poslední stav a nejvýš 3 poznámky (nejnovější první)', s.get('posl') == {'s': 'ok', 'ts': 300} and [p['t'] for p in s.get('pozn', [])] == ['u plotu', 'a', 'b'], s)
    q = [l for l in log() if 'FROM bod_stav WHERE k IN' in (l.get('sql') or '')]
    ok('G3 do dotazu jdou jen platné klíče', q and q[0]['args'] == [K], q)
    base()
    g2 = call('GET', '/body/stav')
    ok('G4 bez klíčů prázdný výsledek, žádný dotaz', g2['status'] == 200 and g2['data'].get('stavy') == {} and not [l for l in log() if 'FROM bod_stav WHERE' in (l.get('sql') or '')], g2)

    n = len(vys); bad = n - sum(vys)
    print('\n%d/%d OK' % (n - bad, n))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
