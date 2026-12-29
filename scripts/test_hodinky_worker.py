# -*- coding: utf-8 -*-
u"""CÍL NAVIGACE Z MOBILU DO HODINEK (v450) v cloud/worker.js — ve V8 nad falešnou D1
(stejný SHIM jako ostatní testy workeru).
  • POST /watch/target {c,la,lo,k,v} uloží cíl, GET ho vrátí; {stop:true} ho smaže,
  • hodnoty vibrací mají meze, bod bez polohy = 400,
  • token hodinek smí cíl jen ČÍST a čtením se zapíše „vyzvednuto", mobil čtením nic nemění,
  • po 12 hodinách se cíl nenabízí, čas jde jako text (32bitové číslo hodinek),
  • bez Pro 402, bez přihlášení 401; /health hlásí watchTarget.
Spuštění:  python scripts/test_hodinky_worker.py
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
import test_prodej_worker as H  # noqa: E402  (SHIM, W, MiniRacer)

NULA = '00' * 32


def main():
    src = io.open(H.W, encoding='utf-8').read().replace('export default {', 'globalThis.WORKER = {')
    r = H.MiniRacer()
    r.eval(H.SHIM)
    r.eval(src)
    vys = []

    def ok(jm, cond, det=''):
        vys.append(bool(cond))
        print(('  OK    ' if cond else '  CHYBA ') + jm + (('  -> ' + str(det)[:300]) if det != '' and not cond else ''))

    def call(method, path, body=None, headers=None):
        r.eval('CALL(%s, %s, %s, %s, ENV())' % (json.dumps(method), json.dumps(path), json.dumps(body), json.dumps(headers or {})))
        out = r.eval('JSON.stringify(OUT)')
        return json.loads(out) if out else None

    def rule(regex, js_fn):
        r.eval('DB.on(%s, %s)' % (regex, js_fn))

    def base(tarif):
        acc = {'id': 'acc1', 'code': 'ABCDEFGH', 'name': 'Tester', 'pass_hash': NULA, 'salt': 'aa', 'iters': 40000, 'tarif': tarif,
               'tarif_do': 0, 'disabled': 0, 'created': 1, 'rec_hash': NULA, 'rec_salt': 'bb'}
        user = {'id': 'u1', 'firm_id': 'f1', 'name': 'Tester', 'role': 'admin', 'disabled': 0, 'acc_id': 'acc1', 'own': 1, 'left_ts': None,
                'perms': '{}', 'auto_lock': 0, 'max_users': 1, 'frozen': 0, 'pass_hash': NULA, 'salt': 'aa', 'iters': 40000}
        r.eval('DB.reset(); globalThis.WT = null;')
        rule('/FROM users u JOIN firms f ON f\\.id = u\\.firm_id WHERE u\\.id=\\?/', 'function(){ return { first: %s }; }' % json.dumps(user))
        rule('/SELECT \\* FROM accounts WHERE id=\\?/', 'function(){ return { first: %s }; }' % json.dumps(acc))
        rule('/INSERT INTO watch_target/', 'function(a){ WT = { f: a[0], u: a[1], data: a[2], ts: a[3], seen: 0 }; return { run: { changes: 1 } }; }')
        rule('/UPDATE watch_target SET data=NULL/', 'function(a){ if (WT) { WT.data = null; WT.ts = a[0]; } return { run: { changes: 1 } }; }')
        rule('/UPDATE watch_target SET seen=/', 'function(a){ if (WT) WT.seen = a[0]; return { run: { changes: 1 } }; }')
        rule('/SELECT data, ts, seen FROM watch_target/', 'function(a){ return { first: (WT && WT.f === a[0] && WT.u === a[1]) ? WT : null }; }')

    # token hodinek = stejný podpis jako účet, navíc `j` (zakázka)
    r.eval('''globalThis.WTOKEN = function () {
      var p = b64u(JSON.stringify({ u: 'u1', f: 'f1', j: 'zakazka', exp: Date.now() + 864e5 }));
      return p + '.' + b64u(String.fromCharCode.apply(null, new Uint8Array(FAKE_SIGN(bytesOf(p))))); };''')
    MOBIL = {'Authorization': 'Bearer ' + r.eval('TOKEN("u1","f1","acc1")')}
    HOD = {'Authorization': 'Bearer ' + r.eval('WTOKEN()')}
    CIL = {'c': '4001', 'la': 50.08751234, 'lo': 14.42101234, 'k': 'hranol', 'v': {'p': 1, 's': 2, 'r': 9, 'i': 1, 'b': 10}}

    base('pro')
    h = call('GET', '/health')
    ok('H /health hlásí watchTarget a v >= 36', h['status'] == 200 and (h['data'].get('v') or 0) >= 36 and h['data'].get('watchTarget') is True, h)
    n = call('GET', '/watch/target', None, HOD)
    ok('T1 nikdy nic neposláno: t null, ts "0"', n['status'] == 200 and n['data'].get('t') is None and n['data'].get('ts') == '0', n)
    p = call('POST', '/watch/target', CIL, MOBIL)
    ok('T2 mobil pošle cíl', p['status'] == 200 and p['data'].get('ok') is True, p)
    m = call('GET', '/watch/target', None, MOBIL)
    ok('T3 čtení z mobilu nic neoznačí jako vyzvednuté', m['status'] == 200 and r.eval('WT.seen') == 0 and m['data'].get('seen') == 0, m)
    g = call('GET', '/watch/target', None, HOD)
    t = (g.get('data') or {}).get('t') or {}
    ok('T4 hodinky dostanou bod i nastavení vibrací (v mezích), čas jako text', g['status'] == 200 and t.get('c') == '4001' and abs(t.get('la', 0) - 50.0875123) < 1e-9
       and t.get('v') == {'p': 1, 's': 2, 'r': 5, 'i': 2, 'b': 10} and isinstance(g['data'].get('ts'), str), g)
    ok('T5 čtením hodinek se cíl označí jako vyzvednutý', r.eval('WT.seen > 0') is True)
    w = call('POST', '/watch/target', CIL, HOD)
    ok('T6 token hodinek cíl měnit nesmí (403)', w['status'] == 403, w)
    b = call('POST', '/watch/target', {'c': 'x', 'la': None, 'lo': 14}, MOBIL)
    ok('T7 bod bez polohy = 400', b['status'] == 400, b)
    r.eval('WT.ts = Date.now() - 13 * 3600e3')
    s = call('GET', '/watch/target', None, HOD)
    ok('T8 po 12 hodinách se cíl nenabízí', s['status'] == 200 and s['data'].get('t') is None, s)
    call('POST', '/watch/target', CIL, MOBIL)
    call('POST', '/watch/target', {'stop': True}, MOBIL)
    e = call('GET', '/watch/target', None, HOD)
    ok('T9 konec navádění bod ze serveru smaže', r.eval('WT.data === null') is True and e['data'].get('t') is None and e['data'].get('ts') != '0', e)
    a = call('GET', '/watch/target')
    ok('T10 bez přihlášení 401', a['status'] == 401, a)
    base('zaklad')
    z = call('POST', '/watch/target', CIL, MOBIL)
    ok('T11 tarif Základ 402', z['status'] == 402, z)

    print('\n%d/%d OK' % (sum(vys), len(vys)))
    return 0 if all(vys) else 1


if __name__ == '__main__':
    sys.exit(main())
