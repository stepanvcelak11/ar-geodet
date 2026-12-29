"""Test js/undo.js ve V8: "Vratit zpet" vrati JEN smazany bod nebo zakazku (v451).
Driv vracelo snimek celeho uloziste a zahodilo, co se ulozilo mezitim."""
import io, json, os, sys

# skripty se pousteji z korene repa i ze scripts/ - cesty poresime jednou tady
REPO = os.path.join(os.path.dirname(os.path.abspath(__file__)), os.pardir) + os.sep
from py_mini_racer import MiniRacer

SHIM = r"""
var window = this;
var writes = { ls_set: 0, ls_del: 0, idb_set: [], idb_del: [] };

var _store = {};
var localStorage = {
  get length(){ return Object.keys(_store).length; },
  key: function(i){ return Object.keys(_store)[i]; },
  getItem: function(k){ return (k in _store) ? _store[k] : null; },
  setItem: function(k, v){ writes.ls_set++; _store[k] = String(v); },
  removeItem: function(k){ writes.ls_del++; delete _store[k]; }
};
window.localStorage = localStorage;

var _idbMem = {};
function _idbSet(k, v){ writes.idb_set.push(k); }
function _idbDel(k){ writes.idb_del.push(k); }

// minimalni DOM (undo.js si staví toast)
function El(){ this.style = { cssText:'' }; this.children = []; }
El.prototype.appendChild = function(c){ this.children.push(c); return c; };
function _find(node, id){
  if (!node) return null;
  if (node.id === id) return node;
  var ch = node.children || [];
  for (var i = 0; i < ch.length; i++){ var r = _find(ch[i], id); if (r) return r; }
  return null;
}
window.document = {
  createElement: function(){ return new El(); },
  getElementById: function(id){ return _find(window.document.body, id); },
  body: new El()
};
window.document.body.appendChild = function(c){ this.children.push(c); return c; };
function setTimeout(){ return 0; }
function clearTimeout(){}
window.setTimeout = setTimeout; window.clearTimeout = clearTimeout;
var location = { reload: function(){ throw new Error('nemelo dojit na reload'); } };
window.location = location;

// appka: body a zakazky jako v logika.js (undo.js je cte i vraci pres globaly)
var persistentCustomPoints = [], pointLines = [], projects = [], activeProjectId = 'default', cas = 0;
var fronta = [];
Promise.all = function(a){ return Promise.resolve(a); };
function deleteCustomPoint(id, skip, batch){ persistentCustomPoints = persistentCustomPoints.filter(function(p){ return p.id !== id; }); pointLines = pointLines.filter(function(l){ return l.aId !== id && l.bId !== id; }); }
window.deleteCustomPoint = deleteCustomPoint;
function agVlozZpet(body, cary){ window.vlozeno = JSON.stringify([body, cary]); body.forEach(function(b){ persistentCustomPoints.push(b); }); cary.forEach(function(l){ pointLines.push(l); }); }
window.agVlozZpet = agVlozZpet;
function deleteProject(){
  var pid = activeProjectId, pref = pid + '_';
  Object.keys(_idbMem).forEach(function(k){ if (k.indexOf(pref) === 0) delete _idbMem[k]; });
  Object.keys(_store).forEach(function(k){ if (k.indexOf(pref) === 0) delete _store[k]; });
  projects = projects.filter(function(p){ return p.id !== pid; }); activeProjectId = projects[0].id;
  _store['arProjectsList'] = JSON.stringify(projects); _store['arActiveProjectId'] = activeProjectId;
  _idbMem = {}; _idbMem[activeProjectId + '_arCustomPoints12'] = '[{"id":"jina"}]';      // hydratace druhe zakazky
}
window.deleteProject = deleteProject;
"""


def ctx():
    c = MiniRacer()
    c.eval(SHIM)
    return c


def load_undo(c):
    c.eval(io.open(REPO + 'js/undo.js', encoding='utf-8').read())


fails = []


def check(name, got, want):
    ok = got == want
    print(('OK   ' if ok else 'CHYBA') + ' ' + name)
    if not ok:
        print('       cekano: %r' % (want,))
        print('       dostal: %r' % (got,))
        fails.append(name)


BTN = "document.body.children[document.body.children.length - 1].children[1]"
CISTO = "writes = { ls_set:0, ls_del:0, idb_set:[], idb_del:[] };"

# ------------------------------------------------------------------------------
# BOD: vrati se jen on a jeho spojnice; co se ulozilo mezitim, zustane.
c = ctx()
c.eval("""
for (var i = 0; i < 40; i++) _store['default_klic' + i] = 'hodnota' + i;
for (var j = 0; j < 3000; j++) persistentCustomPoints.push({ id:'cp_'+j, name:'bod '+j, lat:50+j*1e-6, lng:14 });
pointLines = [{ id:'l1', aId:'cp_5', bId:'cp_6' }, { id:'l2', aId:'cp_7', bId:'cp_8' }];
""")
load_undo(c)
c.eval(CISTO)
c.eval("window.deleteCustomPoint('cp_5', true);")
check('mazani bodu nic nekopiruje do uloziste', c.eval('writes.ls_set + writes.idb_set.length'), 0)
c.eval("persistentCustomPoints.push({ id:'potom', name:'POTOM' }); _store['prihlaseni'] = 'nove';")
c.eval(BTN + ".onclick();")
check('undo vratil bod', c.eval("persistentCustomPoints.some(function(p){ return p.id === 'cp_5'; })"), True)
check('undo vratil spojnici', c.eval("pointLines.length"), 2)
check('bod ulozeny po smazani zustal', c.eval("persistentCustomPoints.some(function(p){ return p.id === 'potom'; })"), True)
check('vlozil se JEN smazany bod', c.eval("JSON.parse(vlozeno)[0].length"), 1)
check('nic jineho v ulozisti se nevratilo', c.eval("_store['prihlaseni']"), 'nove')
check('undo nic nemazalo', c.eval('writes.ls_del + writes.idb_del.length'), 0)

# hromadne mazani (batch) si vraceni nabidne samo — jeden bod se nenabizi
cb = ctx()
cb.eval("persistentCustomPoints = [{ id:'a' }, { id:'b' }];")
load_undo(cb)
pred = cb.eval('document.body.children.length')
cb.eval("window.deleteCustomPoint('a', true, true);")
check('v davce se undo jednoho bodu nenabizi', cb.eval('document.body.children.length'), pred)

# ------------------------------------------------------------------------------
# ZAKAZKA: vrati se jeji klice; zakazka, na kterou se appka prepnula, zustane cela.
c2 = ctx()
c2.eval("""
for (var i = 0; i < 40; i++) _store['p2_klic' + i] = 'hodnota' + i;
_store['default_klic'] = 'moje';
projects = [{id:'default', name:'Vychozi'}, {id:'p2', name:'Druha'}]; activeProjectId = 'p2';
_store['arProjectsList'] = JSON.stringify(projects); _store['arActiveProjectId'] = 'p2';
_idbMem['p2_arCustomPoints12'] = '[{"id":"x","name":"X"}]';
""")
load_undo(c2)
c2.eval("window.deleteProject();")
check('zakazka ubyla', c2.eval("projects.length"), 1)
c2.eval("projects.push({id:'p3', name:'Mezitim'}); _store['default_klic'] = 'nove';")
c2.eval(CISTO); c2.eval(BTN + ".onclick();")
check('undo vratil zakazku a nechal tu mezitim zalozenou', json.loads(c2.eval("JSON.stringify(projects.map(function(p){ return p.id; }))")), ['default', 'p2', 'p3'])
check('zapis do databaze jen u vracene zakazky', json.loads(c2.eval('JSON.stringify(writes.idb_set)')), ['p2_arCustomPoints12'])
check('body druhe zakazky undo NEsmazal', json.loads(c2.eval('JSON.stringify(writes.idb_del)')), [])
check('vratily se vsechny klice zakazky', c2.eval("Object.keys(_store).filter(function(k){ return k.indexOf('p2_') === 0; }).length"), 40)
check('cizi klic zustal novy', c2.eval("_store['default_klic']"), 'nove')
check('aktivni je vracena zakazka', c2.eval("activeProjectId"), 'p2')

# ------------------------------------------------------------------------------
# Kdyz se NIC nesmaze, undo se vubec nesmi nabidnout.
c3 = ctx()
c3.eval("projects = [{id:'default'}]; window.deleteProject = function(){};")
load_undo(c3)
before = c3.eval('document.body.children.length')
c3.eval("window.deleteProject();")
check('bez zmeny se undo nenabidne', c3.eval('document.body.children.length'), before)

print()
if fails:
    print('NEPROSLO: ' + ', '.join(fails))
    sys.exit(1)
print('Vsechny testy prosly.')
