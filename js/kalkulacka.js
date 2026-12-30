// ===== QTRIG - GEODETICKA KALKULACKA =====
// Offline vypocty v rovine S-JTSK (zadava se kladne Y, X jako vsude v appce; uhly v gonech).
// Naradi: smernik+delka, rajon, ortogonalni metoda, protinani vpred z uhlu, protinani z delek,
// volne stanovisko (vyrovnani), polygonovy porad (oboustranne pripojeny a orientovany),
// tachymetrie (polarni davka s vyskami), nivelacni zapisnik.
// Vysledky lze rovnou ulozit jako vlastni body (objevi se v mape, AR i checklistu).
// POZN: pocita se v rovine S-JTSK bez redukce delkoveho zkresleni (-10 az +14 cm/km);
// na bezne kratke ulohy zanedbatelne, u dlouhych poradu merene delky predem zredukujte.
// Nacita se PO logika.js a grafika.js; modal a styly si vytvari sama.

const GON = Math.PI / 200;
function gonNorm(a) { return ((a % 400) + 400) % 400; }
// rozdil uhlu v gonech normalizovany do <-200, 200>
function gonDiff(a, b) { return ((a - b + 600) % 400) - 200; }
function smernik(y1, x1, y2, x2) { return gonNorm(Math.atan2(y2 - y1, x2 - x1) / GON); }
function vzdalYX(y1, x1, y2, x2) { return Math.hypot(y2 - y1, x2 - x1); }
function polarYX(y, x, sm, d) { return { y: y + d * Math.sin(sm * GON), x: x + d * Math.cos(sm * GON) }; }

// Překlad (js/jazyky.js) se zástupci {x}; česky vrací původní text beze změny.
// Jméno _kT (ne T/t): soubor běží v globálním rozsahu a calcHelmert má vlastní „T".
function _kT(cs, o) { var v = cs; try { if (window.AGJazyk) v = AGJazyk.t(cs); } catch (e) { v = cs; } return o ? v.replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : m; }) : v; }

let _calcSaveSeq = 0;
function calcSavePoint(name, Y, X) {
    const c = (typeof agOsy === 'function' && !agOsy().krovak) ? mistniToLatLng(Y, X) : sjtskToLatLng(Y, X);   // v cizině v místním systému
    const newPoint = { id: 'cp_' + Date.now() + '_' + (_calcSaveSeq++) + '_' + Math.round(Math.random() * 1e4), name: name || 'Bod', lat: c.lat, lng: c.lng, cat: 'CUSTOM', type: 'custom' };
    persistentCustomPoints.push(newPoint);
    arPoints.push({ ...newPoint, hidden: false, currentDist: (userLat != null) ? getDistance(userLat, userLng, c.lat, c.lng) : 0 });
    setStoredData('arCustomPoints12', JSON.stringify(persistentCustomPoints));
    drawAllMarkersOnMap(); initARMarkers(); if (typeof updateInfoPanel === 'function') updateInfoPanel();
}

// ---------- pomocnici pro formulare ----------
// ⚠ OPRAVA 13. 9. 2026: agNum() vrací pro prázdné pole NaN, ne null — takže „v == null"
// v _req() nikdy neplatilo, prázdné povinné pole neshodilo „Vyplň: …" a do výsledku
// tekly NaN (viděno: „Kontrola délky na orientaci: měřeno NaN"). Prázdné = null.
function _cv(id) { const el = document.getElementById(id); if (!el) return null; const v = agNum(el.value); return (typeof v === 'number' && isFinite(v)) ? v : null; }
function _cs(id) { const el = document.getElementById(id); return el ? el.value.trim() : ''; }
function _fld(id, label, ph) { return `<label style="margin-top:8px;">${label}</label><input type="text" inputmode="decimal" autocomplete="off" id="${id}" placeholder="${ph || ''}">`; }
function _ptFld(idp, label) {
    return `<label style="margin-top:8px;">${label} <a href="#" onclick="openCalcPicker('${idp}'); return false;" style="color:var(--accent); font-size:calc(12px * var(--ag-font-scale, 1)); font-weight:600; float:right;">vybrat z bodů ▾</a></label>
    <div style="display:flex; gap:8px;"><input type="text" inputmode="decimal" autocomplete="off" id="${idp}-y" placeholder="Y" style="flex:1;"><input type="text" inputmode="decimal" autocomplete="off" id="${idp}-x" placeholder="X" style="flex:1;"></div>`;
}
function _getPt(idp, label) {
    const y = _cv(idp + '-y'), x = _cv(idp + '-x');
    if (y == null || x == null) throw _kT('Vyplň souřadnice: {l}', { l: _kT(label) });
    return { y: Math.abs(y), x: Math.abs(x) };
}
function _req(id, label) { const v = _cv(id); if (v == null) throw _kT('Vyplň: {l}', { l: _kT(label) }); return v; }
function _resBox(html, col) { return `<div class="geo-highlight" style="border-left-color:${col || 'var(--accent)'}; margin-top:14px;">${html}</div>`; }
function _row(l, v) { return `<div class="geo-data-row" style="border:none; padding:3px 0;"><span class="geo-label">${_kT(l)}</span><span class="geo-value">${v}</span></div>`; }
function _calcErr(e) { const out = document.getElementById('calc-result'); if (out) out.innerHTML = _resBox(`<span style="color:var(--danger);">${e}</span>`, 'var(--danger)'); }
function _saveBtnHtml(call) { return `<button class="btn btn-primary" style="margin-top:10px;" onclick="${call}"><svg class="icon"><use href="#i-plus"/></svg> Uložit jako vlastní bod</button>`; }
function fmtGon(g) { return gonNorm(g).toFixed(4); }

// ---------- „UKAŽ POSTUP" (13. 9. 2026, hodnocení pro studenty) ----------
// Výsledek sám o sobě studentovi nestačí — potřebuje vidět VZOREC a MEZIVÝSLEDKY,
// aby si zkontroloval domácí úkol a naučil se, odkud se které číslo bere. Každý
// výpočet proto vedle výsledku poskládá seznam kroků (_krok) a _postupHtml() je
// vykreslí pod výsledek jako číslovaný postup. Přepínač si pamatuje agCalcPostup_v1
// (výchozí ZAPNUTO); vypnutý postup zůstává v DOM sbalený, rozbalí se klepnutím.
// Čísla v krocích jsou TATÁŽ, která vstoupila do výsledku — nic se nepřepočítává
// podruhé, takže postup nemůže „lhát" o výsledku.
const CALC_POSTUP_KEY = 'agCalcPostup_v1';
function _postupOn() { try { return localStorage.getItem(CALC_POSTUP_KEY) !== '0'; } catch (e) { return true; } }
function calcPostupToggle(on) {
    try { localStorage.setItem(CALC_POSTUP_KEY, on ? '1' : '0'); } catch (e) { /* soukromý režim */ }
    document.querySelectorAll('.calc-postup').forEach(d => { d.open = !!on; });
}
function _krok(t, v) { return { t: t, v: v }; }
function _postupHtml(kroky, pozn) {
    if (!kroky || !kroky.length) return '';
    const li = kroky.map(k => '<li><div class="cp-t">' + k.t + '</div>' + (k.v != null ? '<div class="cp-v">' + k.v + '</div>' : '') + '</li>').join('');
    return '<details class="calc-postup"' + (_postupOn() ? ' open' : '') + '><summary>Postup výpočtu</summary><ol class="cp-list">' + li + '</ol>'
        + (pozn ? '<p class="cp-pozn">' + pozn + '</p>' : '') + '</details>';
}
const _f3 = n => n.toFixed(3), _f2 = n => n.toFixed(2), _sg = n => (n >= 0 ? '+' : '−') + Math.abs(n).toFixed(3);
// Kroky směrníku a délky ze souřadnic — používá je rajón, orto, protínání i polygon.
// Kvadrant podle znamének ΔY/ΔX je přesně to, v čem studenti nejčastěji chybují.
function _kvadrant(dy, dx) {
    if (dy >= 0 && dx >= 0) return { k: 'I', vz: 'σ = φ' };
    if (dy >= 0 && dx < 0) return { k: 'II', vz: 'σ = 200 − φ' };
    if (dy < 0 && dx < 0) return { k: 'III', vz: 'σ = 200 + φ' };
    return { k: 'IV', vz: 'σ = 400 − φ' };
}
function _postupSmernik(A, B, ab) {
    const dy = B.y - A.y, dx = B.x - A.x;
    const phi = Math.atan2(Math.abs(dy), Math.abs(dx)) / GON;
    const q = _kvadrant(dy, dx);
    const sm = smernik(A.y, A.x, B.y, B.x);
    return [
        _krok(_kT('Souřadnicové rozdíly {ab}: ΔY = Y<sub>{b}</sub> − Y<sub>{a}</sub>, ΔX = X<sub>{b}</sub> − X<sub>{a}</sub>', { ab: ab, a: ab[0], b: ab[1] }), 'ΔY = ' + _sg(dy) + ' m · ΔX = ' + _sg(dx) + ' m'),
        _krok(_kT('Ostrý úhel φ = arctg(|ΔY| / |ΔX|)'), 'φ = ' + phi.toFixed(4) + ' gon'),
        _krok(_kT('Kvadrant podle znamének (ΔY {sy}, ΔX {sx}) → {k}. kvadrant, {vz}', { sy: (dy >= 0 ? '+' : '−'), sx: (dx >= 0 ? '+' : '−'), k: q.k, vz: q.vz }), 'σ<sub>' + ab + '</sub> = ' + fmtGon(sm) + ' gon'),
        _krok(_kT('Délka s = √(ΔY² + ΔX²)'), 's<sub>' + ab + '</sub> = ' + _f3(Math.hypot(dy, dx)) + ' m')
    ];
}

// vyber existujiciho bodu do formulare (Y/X se doplni v S-JTSK)
let _pickerTarget = null;
function openCalcPicker(idp) {
    _pickerTarget = idp;
    let el = document.getElementById('calc-picker-modal');
    if (!el) {
        el = document.createElement('div');
        el.className = 'modal-overlay'; el.id = 'calc-picker-modal'; el.style.zIndex = '100002';
        el.innerHTML = `<div class="modal-content"><h3 style="color:var(--accent); margin-top:0;">Vybrat bod</h3><div class="modal-body" id="calc-picker-list"></div><button class="btn btn-secondary" style="margin-top:12px;" onclick="document.getElementById('calc-picker-modal').style.display='none'">Zrušit</button></div>`;
        document.body.appendChild(el);
    }
    const list = document.getElementById('calc-picker-list'); list.innerHTML = '';
    let pts = arPoints.filter(p => !p.hidden);
    if (userLat != null) pts = pts.map(p => ({ p: p, d: getDistance(userLat, userLng, p.lat, p.lng) })).sort((a, b) => a.d - b.d).map(o => o.p);
    pts = pts.slice(0, 80);
    if (!pts.length) list.innerHTML = '<p style="text-align:center; opacity:0.7;">Žádné body. Stáhni okolí nebo vlož vlastní.</p>';
    pts.forEach(p => {
        // S-JTSK z GeoCore (jediný autoritativní převod, hlídá pořadí os) — tahle
        // čísla se geodetovi rovnou vypisují do dlaždice a dosazují do formuláře.
        const _sjp = (window.GeoCore && GeoCore.toSJTSK) ? GeoCore.toSJTSK(p.lat, p.lng) : null;
        const Y = _sjp ? _sjp.y : NaN, X = _sjp ? _sjp.x : NaN;
        const item = document.createElement('div'); item.className = 'cluster-list-item';
        item.innerHTML = `<div><div class="cluster-item-title">#${_escHtml(p.name)}</div><div class="cluster-item-subtitle">Y ${Y.toFixed(2)} · X ${X.toFixed(2)}</div></div><div style="font-size:calc(12px * var(--ag-font-scale, 1)); opacity:0.7;">${p.cat}</div>`;
        item.addEventListener('click', () => {
            const fy = document.getElementById(_pickerTarget + '-y'), fx = document.getElementById(_pickerTarget + '-x');
            if (fy) fy.value = Y.toFixed(2); if (fx) fx.value = X.toFixed(2);
            el.style.display = 'none';
        });
        list.appendChild(item);
    });
    el.style.display = 'flex';
}

// ---------- kostra modalu ----------
const CALC_GROUPS = [
    { g: 'poloha', name: 'Polohové úlohy' },
    { g: 'vyrovnani', name: 'Vyrovnání a pořady' },
    { g: 'vysky', name: 'Výšky a tachymetrie' },
    { g: 'pomucky', name: 'Pomůcky' }
];
const CALC_TOOLS = [
    { id: 'smer', g: 'poloha', name: 'Směrník a délka', desc: 'ze souřadnic dvou bodů' },
    { id: 'rajon', g: 'poloha', name: 'Rajón', desc: 'polární metoda — bod ze směru a délky' },
    { id: 'orto', g: 'poloha', name: 'Ortogonální metoda', desc: 'staničení a kolmice od přímky' },
    { id: 'protuhel', g: 'poloha', name: 'Protínání vpřed z úhlů', desc: 'ze dvou stanovisek' },
    { id: 'protdelka', g: 'poloha', name: 'Protínání z délek', desc: 'ze dvou délek' },
    { id: 'volne', g: 'vyrovnani', name: 'Volné stanovisko', desc: 'vyrovnání ze 2+ bodů' },
    { id: 'polygon', g: 'vyrovnani', name: 'Polygonový pořad', desc: 'oboustranně připojený a orientovaný' },
    { id: 'helmert', g: 'vyrovnani', name: 'Helmertova transformace', desc: 'z místního systému do S-JTSK ze 2+ identických bodů' },
    { id: 'tachy', g: 'vysky', name: 'Tachymetrie', desc: 'polární dávka, volitelně s výškami' },
    { id: 'nivel', g: 'vysky', name: 'Nivelační zápisník', desc: 'výšky z čtení zpět/vpřed' },
    { id: 'sci', g: 'pomucky', name: 'Vědecká kalkulačka', desc: 'běžné výpočty a funkce, ° / gon / rad' },
    { id: 'prevod', g: 'pomucky', name: 'Převodník souřadnic', desc: 'S-JTSK ↔ WGS84 ↔ UTM 33N' },
    { id: 'redukce', g: 'pomucky', name: 'Redukce délky do S-JTSK', desc: 'měřítkové zkreslení Křováka' }
];

function ensureCalcModal() {
    if (document.getElementById('calc-modal')) return;
    const el = document.createElement('div');
    el.className = 'modal-overlay'; el.id = 'calc-modal';
    if (!document.getElementById('calc-postup-style')) {
        const st = document.createElement('style'); st.id = 'calc-postup-style';
        st.textContent = '.calc-postup{margin-top:10px;border:1px dashed var(--glass-border,rgba(255,255,255,.18));border-radius:10px;padding:6px 10px;}'
            + '.calc-postup summary{cursor:pointer;font-size:calc(13px * var(--ag-font-scale,1));font-weight:700;color:var(--accent);}'
            + '.cp-list{margin:6px 0 0;padding-left:20px;font-size:calc(12.5px * var(--ag-font-scale,1));}'
            + '.cp-list li{margin:5px 0;}.cp-t{opacity:.85;}.cp-v{font-family:var(--font-mono,ui-monospace,monospace);font-variant-numeric:tabular-nums;margin-top:1px;}'
            + '.cp-pozn{font-size:calc(12px * var(--ag-font-scale,1));opacity:.7;margin:8px 0 2px;}';
        document.head.appendChild(st);
    }
    el.innerHTML = `<div class="modal-content">
        <div style="display:flex; align-items:center; gap:10px; margin-bottom:4px;">
            <button id="calc-back" class="btn btn-secondary" style="display:none; margin:0; padding:8px 14px; width:auto; flex:0 0 auto;" onclick="showCalcHome()">‹ Zpět</button>
            <h3 id="calc-title" style="color:var(--accent); margin:0; flex:1;"><svg class="icon"><use href="#i-calc"/></svg> Kalkulačka</h3>
        </div>
        <div class="modal-body" id="calc-body" style="margin-top:6px;"></div>
        <button class="btn btn-secondary" style="margin-top:14px;" onclick="document.getElementById('calc-modal').style.display='none'">Zavřít</button>
    </div>`;
    document.body.appendChild(el);
}
function openCalcModal() { ensureCalcModal(); showCalcHome(); document.getElementById('calc-modal').style.display = 'flex'; }
function showCalcHome() {
    document.getElementById('calc-back').style.display = 'none';
    document.getElementById('calc-title').innerHTML = '<svg class="icon"><use href="#i-calc"/></svg> Geodetická kalkulačka';
    const body = document.getElementById('calc-body');
    const tile = t => `<div class="cluster-list-item" onclick="showCalcTool('${t.id}')"><div><div class="cluster-item-title">${t.name}</div><div class="cluster-item-subtitle">${t.desc}</div></div><div style="opacity:0.5;">›</div></div>`;
    let html = '<p style="margin:0 0 10px; font-size:calc(12.5px * var(--ag-font-scale, 1)); opacity:0.75;">Výpočty v rovině S-JTSK, úhly v gonech, plně offline. Výsledky lze uložit jako vlastní body.</p>'
        + '<label class="filter-row" style="margin:0 0 6px;"><input type="checkbox" id="calc-postup-sw"' + (_postupOn() ? ' checked' : '') + ' onchange="calcPostupToggle(this.checked)"> Ukazovat postup výpočtu <small style="opacity:.7;">(vzorce a mezivýsledky pod výsledkem)</small></label>';
    CALC_GROUPS.forEach(gr => {
        const tools = CALC_TOOLS.filter(t => t.g === gr.g);
        if (!tools.length) return;
        html += `<div style="font-size:calc(11.5px * var(--ag-font-scale, 1)); font-weight:700; text-transform:uppercase; letter-spacing:0.04em; opacity:0.5; margin:14px 0 6px;">${gr.name}</div>` + tools.map(tile).join('');
    });
    body.innerHTML = html;
}
function showCalcTool(id) {
    const t = CALC_TOOLS.find(x => x.id === id); if (!t) return;
    document.getElementById('calc-back').style.display = 'block';
    document.getElementById('calc-title').innerText = t.name;
    const body = document.getElementById('calc-body');
    body.innerHTML = '';
    window['renderCalc_' + id](body);
}

// ============================================================
// 1) SMERNIK A DELKA
function renderCalc_smer(body) {
    body.innerHTML = _ptFld('sm-a', 'Bod A (stanovisko)') + _ptFld('sm-b', 'Bod B (cíl)')
        + `<button class="btn btn-blue" style="margin-top:14px;" onclick="calcSmer()">Spočítat</button><div id="calc-result"></div>`;
}
function calcSmer() {
    try {
        const A = _getPt('sm-a', 'bod A'), B = _getPt('sm-b', 'bod B');
        const sm = smernik(A.y, A.x, B.y, B.x), d = vzdalYX(A.y, A.x, B.y, B.x);
        document.getElementById('calc-result').innerHTML = _resBox(
            _row('Směrník σ<sub>AB</sub>', fmtGon(sm) + ' gon') + _row('(ve stupních)', (sm * 0.9).toFixed(4) + ' °')
            + _row('Vodorovná délka', d.toFixed(3) + ' m') + _row('ΔY / ΔX', (B.y - A.y).toFixed(3) + ' / ' + (B.x - A.x).toFixed(3) + ' m'))
            + _postupHtml(_postupSmernik(A, B, 'AB').concat([_krok(_kT('Převod na stupně: 1 gon = 0,9°'), (sm * 0.9).toFixed(4) + ' °')]));
    } catch (e) { _calcErr(e); }
}

// ============================================================
// 2) RAJON
function renderCalc_rajon(body) {
    body.innerHTML = _ptFld('rj-st', 'Stanovisko') + _ptFld('rj-or', 'Orientační bod')
        + _fld('rj-cteni-or', 'Čtení na orientaci [gon]', 'např. 0.0000')
        + _fld('rj-cteni', 'Čtení na určovaný bod [gon]', '')
        + _fld('rj-d', 'Vodorovná délka na bod [m]', '')
        + _fld('rj-dor', 'Kontrolní délka na orient. [m]', 'nepovinné')
        + _fld('rj-name', 'Název nového bodu', 'např. 4001')
        + `<button class="btn btn-blue" style="margin-top:14px;" onclick="calcRajon()">Spočítat</button><div id="calc-result"></div>`;
}
let _rajonRes = null;
function calcRajon() {
    try {
        const ST = _getPt('rj-st', 'stanovisko'), OR = _getPt('rj-or', 'orientace');
        const ctO = _req('rj-cteni-or', 'čtení na orientaci'), ct = _req('rj-cteni', 'čtení na bod'), d = _req('rj-d', 'délku');
        const smOr = smernik(ST.y, ST.x, OR.y, OR.x);
        const oposun = gonNorm(smOr - ctO);
        const sm = gonNorm(oposun + ct);
        const P = polarYX(ST.y, ST.x, sm, d);
        _rajonRes = { name: _cs('rj-name') || 'Rajón', y: P.y, x: P.x };
        let ctrl = '';
        const dor = _cv('rj-dor');
        if (dor != null) {
            const dOrPocet = vzdalYX(ST.y, ST.x, OR.y, OR.x);
            ctrl = _row('Kontrola délky na orientaci', _kT('měřeno {a} / ze souřadnic {b} m (rozdíl {c} mm)', { a: dor.toFixed(3), b: dOrPocet.toFixed(3), c: ((dor - dOrPocet) * 1000).toFixed(0) }));
        }
        document.getElementById('calc-result').innerHTML = _resBox(
            _row('Orientační posun', fmtGon(oposun) + ' gon') + _row('Směrník na bod', fmtGon(sm) + ' gon')
            + _row('<b>Y</b>', '<b>' + P.y.toFixed(2) + '</b>') + _row('<b>X</b>', '<b>' + P.x.toFixed(2) + '</b>') + ctrl)
            + _postupHtml(_postupSmernik(ST, OR, 'SO').concat([
                _krok(_kT('Orientační posun o = σ<sub>SO</sub> − čtení na orientaci'), 'o = ' + fmtGon(smOr) + ' − ' + ctO.toFixed(4) + ' = ' + fmtGon(oposun) + ' gon'),
                _krok(_kT('Směrník na určovaný bod σ<sub>SP</sub> = o + čtení na bod'), 'σ<sub>SP</sub> = ' + fmtGon(oposun) + ' + ' + ct.toFixed(4) + ' = ' + fmtGon(sm) + ' gon'),
                _krok(_kT('Polární výpočet: Y<sub>P</sub> = Y<sub>S</sub> + s · sin σ, X<sub>P</sub> = X<sub>S</sub> + s · cos σ'),
                    'Y<sub>P</sub> = ' + _f2(ST.y) + ' ' + _sg(d * Math.sin(sm * GON)) + ' = ' + _f2(P.y) + '<br>X<sub>P</sub> = ' + _f2(ST.x) + ' ' + _sg(d * Math.cos(sm * GON)) + ' = ' + _f2(P.x))
            ]), _kT('Kontrola: změř délku i na orientaci a porovnej s délkou ze souřadnic (pole „Kontrolní délka").'))
            + _saveBtnHtml("calcSavePoint(_rajonRes.name, _rajonRes.y, _rajonRes.x); this.innerText=_kT('Uloženo ✓'); this.disabled=true;");
    } catch (e) { _calcErr(e); }
}

// ============================================================
// 3) ORTOGONALNI METODA
function renderCalc_orto(body) {
    body.innerHTML = _ptFld('or-a', 'Počátek měřické přímky A') + _ptFld('or-b', 'Konec měřické přímky B')
        + _fld('or-s', 'Staničení od A [m]', '')
        + _fld('or-k', 'Kolmice [m]', 'vpravo +, vlevo −')
        + _fld('or-name', 'Název nového bodu', '')
        + `<button class="btn btn-blue" style="margin-top:14px;" onclick="calcOrto()">Spočítat</button><div id="calc-result"></div>`;
}
let _ortoRes = null;
function calcOrto() {
    try {
        const A = _getPt('or-a', 'bod A'), B = _getPt('or-b', 'bod B');
        const s = _req('or-s', 'staničení'), k = _req('or-k', 'kolmici');
        const sm = smernik(A.y, A.x, B.y, B.x);
        const P1 = polarYX(A.y, A.x, sm, s);
        const P = polarYX(P1.y, P1.x, gonNorm(sm + 100), k);
        _ortoRes = { name: _cs('or-name') || 'Orto', y: P.y, x: P.x };
        document.getElementById('calc-result').innerHTML = _resBox(
            _row('Délka přímky AB (ze souřadnic)', vzdalYX(A.y, A.x, B.y, B.x).toFixed(3) + ' m')
            + _row('<b>Y</b>', '<b>' + P.y.toFixed(2) + '</b>') + _row('<b>X</b>', '<b>' + P.x.toFixed(2) + '</b>'))
            + _postupHtml(_postupSmernik(A, B, 'AB').concat([
                _krok(_kT('Pata kolmice na přímce: staničení s po směrníku σ<sub>AB</sub>'), 'Y<sub>1</sub> = ' + _f2(A.y) + ' + ' + _f3(s) + ' · sin σ = ' + _f2(P1.y) + '<br>X<sub>1</sub> = ' + _f2(A.x) + ' + ' + _f3(s) + ' · cos σ = ' + _f2(P1.x)),
                _krok(_kT('Kolmice k: směrník kolmice = σ<sub>AB</sub> + 100 gon (vpravo +, vlevo −)'), 'σ<sub>k</sub> = ' + fmtGon(sm + 100) + ' gon, k = ' + _sg(k) + ' m'),
                _krok('Y<sub>P</sub> = Y<sub>1</sub> + k · sin σ<sub>k</sub>, X<sub>P</sub> = X<sub>1</sub> + k · cos σ<sub>k</sub>', 'Y<sub>P</sub> = ' + _f2(P.y) + ' · X<sub>P</sub> = ' + _f2(P.x))
            ]))
            + _saveBtnHtml("calcSavePoint(_ortoRes.name, _ortoRes.y, _ortoRes.x); this.innerText=_kT('Uloženo ✓'); this.disabled=true;");
    } catch (e) { _calcErr(e); }
}

// ============================================================
// 4) PROTINANI VPRED Z UHLU
function renderCalc_protuhel(body) {
    body.innerHTML = `<p style="font-size:calc(12px * var(--ag-font-scale, 1)); opacity:0.75; margin:0 0 4px;">Úhly se zadávají tak, jak vyjdou z přístroje: úhel = čtení na určovaný bod − čtení na druhé stanovisko (po směru hodinových ručiček, 0–400 gon).</p>`
        + _ptFld('pu-a', 'Stanovisko A') + _ptFld('pu-b', 'Stanovisko B')
        + _fld('pu-ua', 'Úhel na A: od směru A→B k cíli [gon]', '')
        + _fld('pu-ub', 'Úhel na B: od směru B→A k cíli [gon]', '')
        + _fld('pu-name', 'Název nového bodu', '')
        + `<button class="btn btn-blue" style="margin-top:14px;" onclick="calcProtUhel()">Spočítat</button><div id="calc-result"></div>`;
}
let _puRes = null;
function calcProtUhel() {
    try {
        const A = _getPt('pu-a', 'stanovisko A'), B = _getPt('pu-b', 'stanovisko B');
        const ua = _req('pu-ua', 'úhel na A'), ub = _req('pu-ub', 'úhel na B');
        const smAB = smernik(A.y, A.x, B.y, B.x);
        const sm1 = gonNorm(smAB + ua), sm2 = gonNorm(smAB + 200 + ub);
        const den = Math.sin((sm1 - sm2) * GON);
        if (Math.abs(den) < 1e-9) throw 'Záměry jsou rovnoběžné — bod nelze protnout.';
        const t = ((B.y - A.y) * Math.cos(sm2 * GON) - (B.x - A.x) * Math.sin(sm2 * GON)) / den;
        const P = polarYX(A.y, A.x, sm1, t);
        if (t < 0) throw 'Záměry se protínají za zády stanoviska A — zkontroluj úhly.';
        _puRes = { name: _cs('pu-name') || 'Protínání', y: P.y, x: P.x };
        const gamma = Math.abs(gonDiff(sm1, sm2));
        const warn = (gamma < 33 || gamma > 367 || (gamma > 167 && gamma < 233)) ? `<div style="color:var(--warning,#fbbf24); font-size:calc(12px * var(--ag-font-scale, 1)); padding-top:4px;">${_kT('⚠ Úhel protnutí {g} gon je nepříznivý (ideál kolem 100 gon) — výsledek bude málo přesný.', { g: fmtGon(gamma) })}</div>` : '';
        document.getElementById('calc-result').innerHTML = _resBox(
            _row('Směrník A→P', fmtGon(sm1) + ' gon') + _row('Směrník B→P', fmtGon(sm2) + ' gon')
            + _row('<b>Y</b>', '<b>' + P.y.toFixed(2) + '</b>') + _row('<b>X</b>', '<b>' + P.x.toFixed(2) + '</b>') + warn)
            + _postupHtml(_postupSmernik(A, B, 'AB').concat([
                _krok(_kT('Směrníky záměr: σ<sub>AP</sub> = σ<sub>AB</sub> + α, σ<sub>BP</sub> = σ<sub>AB</sub> + 200 + β'), 'σ<sub>AP</sub> = ' + fmtGon(sm1) + ' gon · σ<sub>BP</sub> = ' + fmtGon(sm2) + ' gon'),
                _krok(_kT('Úhel protnutí γ = 200 − α − β (nejlépe 33–167 gon, jinak roste chyba)'), 'γ = ' + gamma.toFixed(4) + ' gon'),
                _krok(_kT('Délka z A na P (sinová věta): s<sub>AP</sub> = s<sub>AB</sub> · sin β / sin γ'), 's<sub>AP</sub> = ' + _f3(t) + ' m'),
                _krok(_kT('Polární výpočet z A: Y<sub>P</sub> = Y<sub>A</sub> + s<sub>AP</sub> · sin σ<sub>AP</sub>, X<sub>P</sub> = X<sub>A</sub> + s<sub>AP</sub> · cos σ<sub>AP</sub>'), 'Y<sub>P</sub> = ' + _f2(P.y) + ' · X<sub>P</sub> = ' + _f2(P.x))
            ]), _kT('Kontrola: spočítej P i z B (polárně přes σ<sub>BP</sub>) — musí vyjít totéž.'))
            + _saveBtnHtml("calcSavePoint(_puRes.name, _puRes.y, _puRes.x); this.innerText=_kT('Uloženo ✓'); this.disabled=true;");
    } catch (e) { _calcErr(e); }
}

// ============================================================
// 5) PROTINANI Z DELEK
function renderCalc_protdelka(body) {
    body.innerHTML = _ptFld('pd-a', 'Bod A') + _ptFld('pd-b', 'Bod B')
        + _fld('pd-da', 'Délka A → bod [m]', '') + _fld('pd-db', 'Délka B → bod [m]', '')
        + `<label style="margin-top:8px;">Poloha bodu vůči směru A→B</label>
        <div class="filter-group" style="display:flex; gap:14px;">
            <label class="filter-row" style="margin:0;"><input type="radio" name="pd-side" value="L" checked> vlevo</label>
            <label class="filter-row" style="margin:0;"><input type="radio" name="pd-side" value="R"> vpravo</label>
        </div>`
        + _fld('pd-name', 'Název nového bodu', '')
        + `<button class="btn btn-blue" style="margin-top:14px;" onclick="calcProtDelka()">Spočítat</button><div id="calc-result"></div>`;
}
let _pdRes = null;
function calcProtDelka() {
    try {
        const A = _getPt('pd-a', 'bod A'), B = _getPt('pd-b', 'bod B');
        const da = _req('pd-da', 'délku z A'), db = _req('pd-db', 'délku z B');
        const c = vzdalYX(A.y, A.x, B.y, B.x);
        if (c < 0.01) throw 'Body A a B jsou totožné.';
        if (da + db < c || Math.abs(da - db) > c) throw _kT('Délky netvoří trojúhelník (vzdálenost AB = {d} m).', { d: c.toFixed(3) });
        const a = (da * da - db * db + c * c) / (2 * c);
        const h2 = da * da - a * a;
        const h = Math.sqrt(Math.max(0, h2));
        const side = document.querySelector('input[name="pd-side"]:checked').value;
        const smAB = smernik(A.y, A.x, B.y, B.x);
        const pata = polarYX(A.y, A.x, smAB, a);
        const P = polarYX(pata.y, pata.x, gonNorm(smAB + (side === 'R' ? 100 : -100)), h);
        _pdRes = { name: _cs('pd-name') || 'Protínání', y: P.y, x: P.x };
        document.getElementById('calc-result').innerHTML = _resBox(
            _row('Vzdálenost AB', c.toFixed(3) + ' m') + _row('Pata kolmice od A', a.toFixed(3) + ' m') + _row('Kolmice', h.toFixed(3) + ' m')
            + _row('<b>Y</b>', '<b>' + P.y.toFixed(2) + '</b>') + _row('<b>X</b>', '<b>' + P.x.toFixed(2) + '</b>'))
            + _postupHtml(_postupSmernik(A, B, 'AB').concat([
                _krok(_kT('Pata kolmice od A (kosinová věta): a = (s<sub>A</sub>² − s<sub>B</sub>² + c²) / 2c'), 'a = (' + _f3(da) + '² − ' + _f3(db) + '² + ' + _f3(c) + '²) / (2 · ' + _f3(c) + ') = ' + _f3(a) + ' m'),
                _krok(_kT('Výška trojúhelníku h = √(s<sub>A</sub>² − a²)'), 'h = ' + _f3(h) + ' m'),
                _krok(_kT(side === 'R' ? 'Pata P<sub>0</sub> polárně po σ<sub>AB</sub> o a, pak kolmice h vpravo (σ + 100)' : 'Pata P<sub>0</sub> polárně po σ<sub>AB</sub> o a, pak kolmice h vlevo (σ − 100)'), 'Y<sub>P</sub> = ' + _f2(P.y) + ' · X<sub>P</sub> = ' + _f2(P.x))
            ]))
            + _saveBtnHtml("calcSavePoint(_pdRes.name, _pdRes.y, _pdRes.x); this.innerText=_kT('Uloženo ✓'); this.disabled=true;");
    } catch (e) { _calcErr(e); }
}

// ============================================================
// 6) VOLNE STANOVISKO (vyrovnani rotace+posun, merictko = 1)
let _vsRows = 0;
function renderCalc_volne(body) {
    _vsRows = 0;
    body.innerHTML = `<p style="font-size:calc(12px * var(--ag-font-scale, 1)); opacity:0.75; margin:0 0 4px;">Na neznámém stanovisku změřte směry a vodorovné délky na 2+ známé body. Vyrovná se poloha stanoviska i orientace (měřítko pevně 1).</p>
        <div id="vs-rows"></div>
        <button class="btn btn-secondary" style="margin-top:8px;" onclick="addVsRow()"><svg class="icon"><use href="#i-plus"/></svg> Přidat záměru</button>
        ${_fld('vs-name', 'Název stanoviska', 'např. 5001')}
        <button class="btn btn-blue" style="margin-top:14px;" onclick="calcVolne()">Vyrovnat</button><div id="calc-result"></div>`;
    addVsRow(); addVsRow();
}
function addVsRow() {
    const i = _vsRows++;
    const div = document.createElement('div');
    div.className = 'geo-highlight'; div.style.cssText = 'margin:8px 0; padding:10px;'; div.id = 'vs-row-' + i;
    div.innerHTML = `<div style="display:flex; justify-content:space-between; align-items:center;"><b style="font-size:calc(13px * var(--ag-font-scale, 1));">${_kT('Záměra {n}', { n: i + 1 })}</b><button class="cp-btn cp-btn-delete" onclick="document.getElementById('vs-row-${i}').remove()"><svg class="icon"><use href="#i-trash"/></svg></button></div>`
        + _ptFld('vs-p' + i, 'Známý bod')
        + `<div style="display:flex; gap:8px;"><div style="flex:1;">${_fld('vs-psi' + i, 'Směr [gon]', '')}</div><div style="flex:1;">${_fld('vs-d' + i, 'Vod. délka [m]', '')}</div></div>`;
    document.getElementById('vs-rows').appendChild(div);
}
let _vsRes = null;
function calcVolne() {
    try {
        const obs = [];
        for (let i = 0; i < _vsRows; i++) {
            if (!document.getElementById('vs-row-' + i)) continue;
            const y = _cv('vs-p' + i + '-y'), x = _cv('vs-p' + i + '-x'), psi = _cv('vs-psi' + i), d = _cv('vs-d' + i);
            if (y == null && x == null && psi == null && d == null) continue;
            if (y == null || x == null || psi == null || d == null) throw _kT('Záměra {n} není kompletní.', { n: i + 1 });
            obs.push({ gy: Math.abs(y), gx: Math.abs(x), ly: d * Math.sin(psi * GON), lx: d * Math.cos(psi * GON), psi: psi, d: d });
        }
        if (obs.length < 2) throw 'Zadej aspoň 2 kompletní záměry.';
        const n = obs.length;
        const lcy = obs.reduce((a, o) => a + o.ly, 0) / n, lcx = obs.reduce((a, o) => a + o.lx, 0) / n;
        const gcy = obs.reduce((a, o) => a + o.gy, 0) / n, gcx = obs.reduce((a, o) => a + o.gx, 0) / n;
        // LS rotace local->global: maximalizace c*SUM(g.l) + s*SUM(cross)
        let sA = 0, sB = 0;
        obs.forEach(o => { const ly = o.ly - lcy, lx = o.lx - lcx, gy = o.gy - gcy, gx = o.gx - gcx; sA += gy * ly + gx * lx; sB += gx * ly - gy * lx; });
        const th = Math.atan2(sB, sA), cT = Math.cos(th), sT = Math.sin(th);
        const rot = (ly, lx) => ({ y: cT * ly - sT * lx, x: sT * ly + cT * lx });
        const rl = rot(lcy, lcx);
        const S = { y: gcy - rl.y, x: gcx - rl.x };
        let vv = 0; const resRows = obs.map((o, i) => {
            const r = rot(o.ly, o.lx); const py = S.y + r.y, px = S.x + r.x;
            const vy = py - o.gy, vx = px - o.gx; vv += vy * vy + vx * vx;
            return _row(_kT('Záměra {n} — odchylka', { n: i + 1 }), 'ΔY ' + (vy * 100).toFixed(1) + ' cm · ΔX ' + (vx * 100).toFixed(1) + ' cm');
        }).join('');
        const m0 = (2 * n - 3) > 0 ? Math.sqrt(vv / (2 * n - 3)) : null;
        const oposun = gonNorm(-th / GON);
        _vsRes = { name: _cs('vs-name') || 'Stanovisko', y: S.y, x: S.x };
        document.getElementById('calc-result').innerHTML = _resBox(
            _row('<b>Stanovisko Y</b>', '<b>' + S.y.toFixed(2) + '</b>') + _row('<b>Stanovisko X</b>', '<b>' + S.x.toFixed(2) + '</b>')
            + _row('Orientační posun', _kT('{g} gon (směrník = posun + čtení)', { g: fmtGon(oposun) }))
            + (m0 != null ? _row('Stř. chyba vyrovnání m₀', '±' + (m0 * 100).toFixed(1) + ' cm') : _row('Nadbytečná měření', 'žádná (2 záměry = bez kontroly)'))
            + resRows)
            + _saveBtnHtml("calcSavePoint(_vsRes.name, _vsRes.y, _vsRes.x); this.innerText=_kT('Uloženo ✓'); this.disabled=true;");
    } catch (e) { _calcErr(e); }
}

// ============================================================
// 7) POLYGONOVY PORAD (oboustranne pripojeny a orientovany, levostranne uhly)
let _pgRows = 0;
function renderCalc_polygon(body) {
    _pgRows = 0;
    body.innerHTML = `<p style="font-size:calc(12px * var(--ag-font-scale, 1)); opacity:0.75; margin:0 0 4px;">Vrcholové úhly levostranné (po směru hodinových ručiček od záměry zpět k záměře vpřed). Úhlový i polohový uzávěr se rozdělí automaticky.</p>`
        + _ptFld('pg-o1', 'Orientace na počátku (bod „zpět")') + _ptFld('pg-p1', 'Počáteční bod pořadu')
        + _fld('pg-w1', 'Vrcholový úhel na počátečním bodě [gon]', '')
        + `<div id="pg-rows"></div>
        <button class="btn btn-secondary" style="margin-top:8px;" onclick="addPgRow()"><svg class="icon"><use href="#i-plus"/></svg> Přidat mezilehlý bod</button>`
        + _fld('pg-dlast', 'Délka poslední strany (na koncový bod) [m]', '')
        + _ptFld('pg-pk', 'Koncový bod pořadu') + _fld('pg-wk', 'Vrcholový úhel na koncovém bodě [gon]', '')
        + _ptFld('pg-o2', 'Orientace na konci (bod „vpřed")')
        + `<button class="btn btn-blue" style="margin-top:14px;" onclick="calcPolygon()">Vyrovnat pořad</button><div id="calc-result"></div>`;
    addPgRow();
}
// ⚠ OPRAVA 13. 9. 2026: pole řádků se jmenovala 'pg-d'+i / 'pg-w'+i / 'pg-n'+i, takže
// DRUHÝ mezilehlý bod měl úhel v poli id="pg-w1" — stejné id jako „Vrcholový úhel na
// počátečním bodě". getElementById vrátí první z nich, takže se pro druhý bod četl
// počáteční úhel a pořad se 2+ mezilehlými body vycházel s uzávěrem v desítkách gonů.
// Odhalily to cvičné úlohy (klíč ≠ kalkulačka). Řádky mají teď předponu 'pg-r'.
function addPgRow() {
    const i = _pgRows++;
    const div = document.createElement('div');
    div.className = 'geo-highlight'; div.style.cssText = 'margin:8px 0; padding:10px;'; div.id = 'pg-row-' + i;
    div.innerHTML = `<div style="display:flex; justify-content:space-between; align-items:center;"><b style="font-size:calc(13px * var(--ag-font-scale, 1));">${_kT('Mezilehlý bod {n}', { n: i + 1 })}</b><button class="cp-btn cp-btn-delete" onclick="document.getElementById('pg-row-${i}').remove()"><svg class="icon"><use href="#i-trash"/></svg></button></div>
        <div style="display:flex; gap:8px;"><div style="flex:1;">${_fld('pg-rd' + i, 'Délka předchozí strany [m]', '')}</div><div style="flex:1;">${_fld('pg-rw' + i, 'Vrcholový úhel [gon]', '')}</div></div>`
        + _fld('pg-rn' + i, 'Název bodu', 'PB' + (i + 1));
    document.getElementById('pg-rows').appendChild(div);
}
let _pgRes = null;
function calcPolygon() {
    try {
        const O1 = _getPt('pg-o1', 'orientaci na počátku'), P1 = _getPt('pg-p1', 'počáteční bod');
        const PK = _getPt('pg-pk', 'koncový bod'), O2 = _getPt('pg-o2', 'orientaci na konci');
        const w1 = _req('pg-w1', 'úhel na počátku'), wk = _req('pg-wk', 'úhel na konci'), dLast = _req('pg-dlast', 'délku poslední strany');
        const mids = [];
        for (let i = 0; i < _pgRows; i++) {
            if (!document.getElementById('pg-row-' + i)) continue;
            const d = _cv('pg-rd' + i), w = _cv('pg-rw' + i);
            if (d == null && w == null) continue;
            if (d == null || w == null) throw _kT('Mezilehlý bod {n} není kompletní.', { n: i + 1 });
            mids.push({ d: d, w: w, name: _cs('pg-rn' + i) || ('PB' + (i + 1)) });
        }
        const angles = [w1].concat(mids.map(m => m.w)).concat([wk]);   // K uhlu
        const lengths = mids.map(m => m.d).concat([dLast]);            // K-1 delek
        const K = angles.length;
        // uhlovy uzaver: smerniky postupne, porovnat s pripojovacim smernikem na konci.
        // sm drzime jako "prichozi smer" (na vrcholu se otoci +200 a pricte levostranny uhel);
        // pro pocatek je prichozi smer = smernik orientace->pocatek
        const smStart = gonNorm(smernik(P1.y, P1.x, O1.y, O1.x) + 200);
        let sm = smStart;
        angles.forEach(w => { sm = gonNorm(sm + w + 200); });
        const smEndSpoctene = sm;
        const smEndKnown = smernik(PK.y, PK.x, O2.y, O2.x);
        const Ow = gonDiff(smEndKnown, sm);
        const dw = Ow / K;
        // souradnice s opravenymi uhly
        sm = smStart;
        const pts = []; let cy = P1.y, cx = P1.x;
        const kroky = [];
        for (let i = 0; i < K - 1; i++) {
            sm = gonNorm(sm + angles[i] + dw + 200);
            const p = polarYX(cy, cx, sm, lengths[i]);
            pts.push({ y: p.y, x: p.x, sm: sm, d: lengths[i], dy: p.y - cy, dx: p.x - cx });
            cy = p.y; cx = p.x;
        }
        const sumD = lengths.reduce((a, b) => a + b, 0);
        const oY = PK.y - cy, oX = PK.x - cx;
        const op = Math.hypot(oY, oX);
        // rozdeleni polohoveho uzaveru umerne delkam
        let accD = 0;
        const fixed = pts.map((p, i) => { accD += p.d; return { y: p.y + oY * accD / sumD, x: p.x + oX * accD / sumD }; });
        _pgRes = mids.map((m, i) => ({ name: m.name, y: fixed[i].y, x: fixed[i].x }));
        let rows = _pgRes.map(p => _row('<b>' + _pdEsc(p.name) + '</b>', 'Y ' + p.y.toFixed(2) + ' · X ' + p.x.toFixed(2))).join('');
        const relTxt = op > 0.0005 ? '1 : ' + Math.round(sumD / op) : '—';
        const kontrola = _row('Kontrola dopočtu na koncový bod', 'ΔY ' + (oY * 100).toFixed(1) + ' cm · ΔX ' + (oX * 100).toFixed(1) + ' cm');
        const sumW = angles.reduce((a, b) => a + b, 0);
        kroky.push(_krok(_kT('Připojovací směrník na počátku σ<sub>P1→O1</sub> (ze souřadnic) a koncový σ<sub>PK→O2</sub>'), 'σ<sub>P1→O1</sub> = ' + fmtGon(smStart - 200) + ' gon · σ<sub>PK→O2</sub> = ' + fmtGon(smEndKnown) + ' gon'));
        kroky.push(_krok(_kT('Směrníky postupně: σ<sub>i+1</sub> = σ<sub>i</sub> + ω<sub>i</sub> ± 200 (levostranné úhly), Σω = {s} gon přes {k} vrcholů', { s: sumW.toFixed(4), k: K }), _kT('spočtený koncový směrník = {g} gon', { g: fmtGon(smEndSpoctene) })));
        kroky.push(_krok(_kT('Úhlový uzávěr O<sub>ω</sub> = σ<sub>konc. daný</sub> − σ<sub>konc. spočtený</sub>; oprava na každý úhel = O<sub>ω</sub> / K'), _kT('O<sub>ω</sub> = {o} cc · oprava {d} cc na úhel', { o: (Ow * 10000).toFixed(0), d: (dw * 10000).toFixed(1) })));
        kroky.push(_krok(_kT('Souřadnicové rozdíly stran z opravených směrníků: ΔY = s · sin σ, ΔX = s · cos σ'),
            pts.map((p, i) => _kT('strana {n}', { n: i + 1 }) + ': σ = ' + fmtGon(p.sm) + ' gon, s = ' + _f3(p.d) + ' m → ΔY ' + _sg(p.dy) + ', ΔX ' + _sg(p.dx)).join('<br>')));
        kroky.push(_krok(_kT('Souřadnicové uzávěry: O<sub>Y</sub> = Y<sub>K daný</sub> − Y<sub>K spočtený</sub>, O<sub>X</sub> obdobně; polohový uzávěr O<sub>p</sub> = √(O<sub>Y</sub>² + O<sub>X</sub>²)'), 'O<sub>Y</sub> = ' + (oY * 100).toFixed(1) + ' cm · O<sub>X</sub> = ' + (oX * 100).toFixed(1) + ' cm · O<sub>p</sub> = ' + (op * 100).toFixed(1) + ' cm (1 : ' + (op > 0.0005 ? Math.round(sumD / op) : '∞') + ')'));
        kroky.push(_krok(_kT('Opravy souřadnic úměrně délkám: v<sub>Y,i</sub> = O<sub>Y</sub> · Σs<sub>1..i</sub> / Σs'), _kT('Σs = {s} m — opravené souřadnice jsou ve výsledku výš', { s: _f2(sumD) })));
        document.getElementById('calc-result').innerHTML = _resBox(
            _row('Úhlový uzávěr O<sub>ω</sub>', (Ow * 10000).toFixed(0) + ' cc (' + fmtGon(Math.abs(Ow)) + ' gon)')
            + _row('Polohový uzávěr', _kT('{c} cm (relativně {r})', { c: (op * 100).toFixed(1), r: relTxt }))
            + _row('Délka pořadu Σd', sumD.toFixed(2) + ' m') + kontrola
            + '<hr style="border-color:rgba(255,255,255,0.12); margin:8px 0;">' + (rows || _row('Mezilehlé body', 'žádné'))
        ) + _postupHtml(kroky, _kT('Mezní odchylky uzávěrů podle třídy přesnosti najdeš v Příručce → Předpisy a odchylky.')) + (_pgRes.length ? `<button class="btn btn-primary" style="margin-top:10px;" onclick="_pgRes.forEach(p => calcSavePoint(p.name, p.y, p.x)); this.innerText=_kT('Uloženo ✓ ({n})', { n: _pgRes.length }); this.disabled=true;"><svg class="icon"><use href="#i-plus"/></svg> ${_kT('Uložit mezilehlé body ({n})', { n: _pgRes.length })}</button>` : '');
    } catch (e) { _calcErr(e); }
}

// ============================================================
// 8) TACHYMETRIE (polarni davka, volitelne sikme delky + zenitove uhly a vysky)
let _tcRows = 0;
function renderCalc_tachy(body) {
    _tcRows = 0;
    body.innerHTML = _ptFld('tc-st', 'Stanovisko')
        + `<div style="display:flex; gap:8px;"><div style="flex:1;">${_fld('tc-z', 'Výška stanoviska Z [m]', 'nepovinné')}</div><div style="flex:1;">${_fld('tc-vp', 'Výška přístroje [m]', '')}</div></div>`
        + _ptFld('tc-or', 'Orientační bod') + _fld('tc-cteni-or', 'Čtení na orientaci [gon]', 'např. 0.0000')
        + `<label class="filter-row" style="margin-top:10px;"><input type="checkbox" id="tc-sikme" checked> Šikmé délky + zenitové úhly (jinak vodorovné)</label>
        <label class="filter-row"><input type="checkbox" id="tc-red"> Redukovat délky do S-JTSK (zkreslení Křováka, −10 až +14 cm/km)</label>
        <div id="tc-rows"></div>
        <button class="btn btn-secondary" style="margin-top:8px;" onclick="addTcRow()"><svg class="icon"><use href="#i-plus"/></svg> Přidat bod</button>
        <button class="btn btn-blue" style="margin-top:14px;" onclick="calcTachy()">Spočítat dávku</button><div id="calc-result"></div>`;
    addTcRow();
}
function addTcRow() {
    const i = _tcRows++;
    const div = document.createElement('div');
    div.className = 'geo-highlight'; div.style.cssText = 'margin:8px 0; padding:10px;'; div.id = 'tc-row-' + i;
    div.innerHTML = `<div style="display:flex; justify-content:space-between; align-items:center;"><b style="font-size:calc(13px * var(--ag-font-scale, 1));">${_kT('Bod {n}', { n: i + 1 })}</b><button class="cp-btn cp-btn-delete" onclick="document.getElementById('tc-row-${i}').remove()"><svg class="icon"><use href="#i-trash"/></svg></button></div>`
        + _fld('tc-n' + i, 'Název', 'b' + (i + 1))
        + `<div style="display:flex; gap:8px;"><div style="flex:1;">${_fld('tc-psi' + i, 'Směr [gon]', '')}</div><div style="flex:1;">${_fld('tc-dd' + i, 'Délka [m]', '')}</div></div>
        <div style="display:flex; gap:8px;"><div style="flex:1;">${_fld('tc-zen' + i, 'Zenitový úhel [gon]', '100')}</div><div style="flex:1;">${_fld('tc-vc' + i, 'Výška cíle [m]', '')}</div></div>`;
    document.getElementById('tc-rows').appendChild(div);
}
let _tcRes = null;
function calcTachy() {
    try {
        const ST = _getPt('tc-st', 'stanovisko'), OR = _getPt('tc-or', 'orientaci');
        const ctO = _req('tc-cteni-or', 'čtení na orientaci');
        const Zst = _cv('tc-z'), vp = _cv('tc-vp') || 0;
        const sikme = document.getElementById('tc-sikme').checked;
        const redEl = document.getElementById('tc-red');
        // redukce meritkoveho zkresleni Krovaka (funkce vyse v "Redukce delky"):
        // meritko se v ramci jedne davky prakticky nemeni -> staci u stanoviska
        const mRed = (redEl && redEl.checked) ? _sjtskScale(ST.y, ST.x) : 1;
        const oposun = gonNorm(smernik(ST.y, ST.x, OR.y, OR.x) - ctO);
        _tcRes = [];
        let rows = '';
        for (let i = 0; i < _tcRows; i++) {
            if (!document.getElementById('tc-row-' + i)) continue;
            const psi = _cv('tc-psi' + i), dd = _cv('tc-dd' + i);
            if (psi == null && dd == null) continue;
            if (psi == null || dd == null) throw _kT('Bod {n}: chybí směr nebo délka.', { n: i + 1 });
            const name = _cs('tc-n' + i) || ('b' + (i + 1));
            const zen = _cv('tc-zen' + i), vc = _cv('tc-vc' + i) || 0;
            let dh = dd, dz = null;
            if (sikme) {
                if (zen == null) throw _kT('Bod {n}: chybí zenitový úhel.', { n: i + 1 });
                dh = dd * Math.sin(zen * GON);
                dz = dd * Math.cos(zen * GON);
            }
            const sm = gonNorm(oposun + psi);
            const P = polarYX(ST.y, ST.x, sm, dh * mRed);
            let Z = null;
            if (Zst != null && dz != null) Z = Zst + vp + dz - vc;
            _tcRes.push({ name: name, y: P.y, x: P.x, z: Z });
            rows += _row('<b>' + name + '</b>', 'Y ' + P.y.toFixed(2) + ' · X ' + P.x.toFixed(2) + (Z != null ? ' · Z ' + Z.toFixed(2) : ''));
        }
        if (!_tcRes.length) throw 'Zadej aspoň jeden bod.';
        document.getElementById('calc-result').innerHTML = _resBox(_row('Orientační posun', fmtGon(oposun) + ' gon')
            + (mRed !== 1 ? _row('Redukce do S-JTSK', 'm = ' + mRed.toFixed(7) + ' (' + (((mRed - 1) * 100000) >= 0 ? '+' : '') + ((mRed - 1) * 100000).toFixed(1) + ' cm/km)') : '')
            + rows)
            + `<button class="btn btn-primary" style="margin-top:10px;" onclick="_tcRes.forEach(p => calcSavePoint(p.name, p.y, p.x)); this.innerText=_kT('Uloženo ✓ ({n})', { n: _tcRes.length }); this.disabled=true;"><svg class="icon"><use href="#i-plus"/></svg> ${_kT('Uložit vše jako body ({n})', { n: _tcRes.length })}</button>`;
    } catch (e) { _calcErr(e); }
}

// ============================================================
// 9) NIVELACNI ZAPISNIK (technicka nivelace mezi znamymi body)
let _nvRows = 0;
function renderCalc_nivel(body) {
    _nvRows = 0;
    body.innerHTML = _fld('nv-ha', 'Výška výchozího bodu A [m]', '')
        + `<div id="nv-rows"></div>
        <button class="btn btn-secondary" style="margin-top:8px;" onclick="addNvRow()"><svg class="icon"><use href="#i-plus"/></svg> Přidat sestavu</button>`
        + _fld('nv-hb', 'Výška koncového bodu B [m]', 'nepovinné — pro uzávěr')
        + `<button class="btn btn-blue" style="margin-top:14px;" onclick="calcNivel()">Spočítat</button><div id="calc-result"></div>`;
    addNvRow(); addNvRow();
}
function addNvRow() {
    const i = _nvRows++;
    const div = document.createElement('div');
    div.className = 'geo-highlight'; div.style.cssText = 'margin:8px 0; padding:10px;'; div.id = 'nv-row-' + i;
    div.innerHTML = `<div style="display:flex; justify-content:space-between; align-items:center;"><b style="font-size:calc(13px * var(--ag-font-scale, 1));">${_kT('Sestava {n}', { n: i + 1 })}</b><button class="cp-btn cp-btn-delete" onclick="document.getElementById('nv-row-${i}').remove()"><svg class="icon"><use href="#i-trash"/></svg></button></div>
        <div style="display:flex; gap:8px;"><div style="flex:1;">${_fld('nv-b' + i, 'Čtení zpět [m]', '')}</div><div style="flex:1;">${_fld('nv-f' + i, 'Čtení vpřed [m]', '')}</div></div>`;
    document.getElementById('nv-rows').appendChild(div);
}
function calcNivel() {
    try {
        const HA = _req('nv-ha', 'výšku výchozího bodu');
        const HBknown = _cv('nv-hb');
        const rows = [];
        for (let i = 0; i < _nvRows; i++) {
            if (!document.getElementById('nv-row-' + i)) continue;
            const b = _cv('nv-b' + i), f = _cv('nv-f' + i);
            if (b == null && f == null) continue;
            if (b == null || f == null) throw _kT('Sestava {n} není kompletní.', { n: i + 1 });
            rows.push({ b: b, f: f });
        }
        if (!rows.length) throw 'Zadej aspoň jednu sestavu.';
        const n = rows.length;
        const sumB = rows.reduce((a, r) => a + r.b, 0), sumF = rows.reduce((a, r) => a + r.f, 0);
        const dH = sumB - sumF;
        let uz = null, opr = 0;
        if (HBknown != null) { uz = HBknown - (HA + dH); opr = uz / n; }
        let H = HA, out = '';
        rows.forEach((r, i) => {
            H += (r.b - r.f) + opr;
            const lbl = (i === n - 1) ? '<b>Koncový bod B</b>' : _kT('Přestavový bod {n}', { n: i + 1 });
            out += _row(lbl, (i === n - 1 ? '<b>' : '') + H.toFixed(3) + ' m' + (i === n - 1 ? '</b>' : ''));
        });
        document.getElementById('calc-result').innerHTML = _resBox(
            _row('Σ zpět − Σ vpřed', _kT('{h} m (převýšení A→B)', { h: dH.toFixed(3) }))
            + (uz != null ? _row('Výškový uzávěr', _kT('{u} mm (oprava {o} mm/sestavu)', { u: (uz * 1000).toFixed(1), o: (opr * 1000).toFixed(2) })) : _row('Uzávěr', 'nelze — neznámá výška B'))
            + '<hr style="border-color:rgba(255,255,255,0.12); margin:8px 0;">' + out)
            + _postupHtml([
                _krok(_kT('Převýšení sestavy h<sub>i</sub> = čtení zpět − čtení vpřed; celkem Δh = Σzpět − Σvpřed'), _kT('Σzpět = {b} · Σvpřed = {f} → Δh = {h} m', { b: _f3(sumB), f: _f3(sumF), h: _f3(dH) })),
                uz != null ? _krok(_kT('Uzávěr O<sub>h</sub> = H<sub>B daná</sub> − (H<sub>A</sub> + Δh); oprava na sestavu = O<sub>h</sub> / n'), _kT('O<sub>h</sub> = {u} mm / {n} sestav = {o} mm', { u: (uz * 1000).toFixed(1), n: n, o: (opr * 1000).toFixed(2) }))
                    : _krok(_kT('Bez známé výšky B nejde uzávěr spočítat — pořad je jen „vložený", chyba se nekontroluje'), null),
                _krok(_kT('Výšky postupně: H<sub>i</sub> = H<sub>i−1</sub> + h<sub>i</sub> + oprava'), 'H<sub>B</sub> = ' + _f3(H) + ' m')
            ], _kT('Mezní odchylka TN: Δ = 40·√R mm (R v km) — viz Příručka → Předpisy a odchylky.'));
    } catch (e) { _calcErr(e); }
}

// ============================================================
// 9b) HELMERTOVA (PODOBNOSTNI) TRANSFORMACE — 13. 9. 2026
// Do te doby byla Lokalizace (Helmert) jen TERENNI nastroj (js/localization-helmert.js):
// identicke body se v nem MERILY mobilem s ±3 m, takze parametry vychazely ze sumu.
// Hodnoceni pro studenty ten nastroj dalo stranou (hidden) a ulohu prineslo sem,
// kde se s ni student potka na cviceni: souradnice identickych bodu ZADA (mistni
// system z totalky, cilovy S-JTSK), appka vyrovna rotaci, meritko a posun metodou
// nejmensich ctvercu, ukaze opravy na identickych bodech a prevede dalsi body.
// Matematika je tataz jako u volneho stanoviska (rotace + posun), navic meritko q:
//   Y = q·(cosθ·y − sinθ·x) + tY,  X = q·(sinθ·y + cosθ·x) + tX,
// s tezistem obou soustav vpredu, aby posun vysel primo z rozdilu tezist.
let _hmRows = 0, _hmRes = null;
function renderCalc_helmert(body) {
    _hmRows = 0;
    body.innerHTML = `<p style="font-size:calc(12px * var(--ag-font-scale, 1)); opacity:0.75; margin:0 0 4px;">Zadej 2+ identické body: souřadnice v <b>místním</b> systému (y, x) a tytéž body v <b>S-JTSK</b> (Y, X). Vyrovná se rotace, měřítko a posun; se 3+ body vyjdou i opravy.</p>
        <div id="hm-rows"></div>
        <button class="btn btn-secondary" style="margin-top:8px;" onclick="addHmRow()"><svg class="icon"><use href="#i-plus"/></svg> Přidat identický bod</button>
        <label style="margin-top:12px;">Bod k převodu (místní y, x) — nepovinné</label>
        <div style="display:flex; gap:8px;"><input type="text" inputmode="decimal" autocomplete="off" id="hm-t-y" placeholder="y" style="flex:1;"><input type="text" inputmode="decimal" autocomplete="off" id="hm-t-x" placeholder="x" style="flex:1;"></div>`
        + _fld('hm-name', 'Název převedeného bodu', 'např. 5001')
        + `<button class="btn btn-blue" style="margin-top:14px;" onclick="calcHelmert()">Spočítat</button><div id="calc-result"></div>`;
    addHmRow(); addHmRow();
}
function addHmRow() {
    const i = _hmRows++;
    const div = document.createElement('div');
    div.className = 'geo-highlight'; div.style.cssText = 'margin:8px 0; padding:10px;'; div.id = 'hm-row-' + i;
    div.innerHTML = `<div style="display:flex; justify-content:space-between; align-items:center;"><b style="font-size:calc(13px * var(--ag-font-scale, 1));">${_kT('Identický bod {n}', { n: i + 1 })}</b><button class="cp-btn cp-btn-delete" onclick="document.getElementById('hm-row-${i}').remove()">✕</button></div>
        <label style="margin-top:6px;">Místní y, x</label>
        <div style="display:flex; gap:8px;"><input type="text" inputmode="decimal" autocomplete="off" id="hm-l${i}-y" placeholder="y" style="flex:1;"><input type="text" inputmode="decimal" autocomplete="off" id="hm-l${i}-x" placeholder="x" style="flex:1;"></div>`
        + _ptFld('hm-g' + i, 'S-JTSK Y, X');
    document.getElementById('hm-rows').appendChild(div);
}
function calcHelmert() {
    try {
        const obs = [];
        for (let i = 0; i < _hmRows; i++) {
            if (!document.getElementById('hm-row-' + i)) continue;
            const ly = _cv('hm-l' + i + '-y'), lx = _cv('hm-l' + i + '-x'), gy = _cv('hm-g' + i + '-y'), gx = _cv('hm-g' + i + '-x');
            if (ly == null && lx == null && gy == null && gx == null) continue;
            if (ly == null || lx == null || gy == null || gx == null) throw _kT('Identický bod {n} není kompletní.', { n: i + 1 });
            obs.push({ ly: ly, lx: lx, gy: Math.abs(gy), gx: Math.abs(gx) });
        }
        if (obs.length < 2) throw 'Zadej aspoň 2 identické body.';
        const n = obs.length;
        const lcy = obs.reduce((a, o) => a + o.ly, 0) / n, lcx = obs.reduce((a, o) => a + o.lx, 0) / n;
        const gcy = obs.reduce((a, o) => a + o.gy, 0) / n, gcx = obs.reduce((a, o) => a + o.gx, 0) / n;
        let sA = 0, sB = 0, sL = 0;
        obs.forEach(o => { const ly = o.ly - lcy, lx = o.lx - lcx, gy = o.gy - gcy, gx = o.gx - gcx; sA += gy * ly + gx * lx; sB += gx * ly - gy * lx; sL += ly * ly + lx * lx; });
        if (sL < 1e-9) throw 'Identické body jsou totožné — transformaci nelze určit.';
        const c = sA / sL, sn = sB / sL;                 // c = q·cosθ, sn = q·sinθ
        const q = Math.hypot(c, sn), th = Math.atan2(sn, c);
        const tr = (y, x) => ({ y: c * y - sn * x, x: sn * y + c * x });
        const rl = tr(lcy, lcx);
        const T = { y: gcy - rl.y, x: gcx - rl.x };
        let vv = 0; const resRows = obs.map((o, i) => {
            const r = tr(o.ly, o.lx); const vy = T.y + r.y - o.gy, vx = T.x + r.x - o.gx; vv += vy * vy + vx * vx;
            return _row(_kT('Bod {n} — oprava', { n: i + 1 }), 'v<sub>Y</sub> ' + (vy * 100).toFixed(1) + ' cm · v<sub>X</sub> ' + (vx * 100).toFixed(1) + ' cm');
        }).join('');
        const m0 = (2 * n - 4) > 0 ? Math.sqrt(vv / (2 * n - 4)) : null;
        let out = '', kroky = [
            _krok(_kT('Těžiště obou soustav: y<sub>T</sub>, x<sub>T</sub> (místní) a Y<sub>T</sub>, X<sub>T</sub> (S-JTSK) — průměry souřadnic identických bodů'), _kT('místní ({y}, {x}) · S-JTSK ({Y}, {X})', { y: _f3(lcy), x: _f3(lcx), Y: _f2(gcy), X: _f2(gcx) })),
            _krok(_kT('Redukce na těžiště: y′ = y − y<sub>T</sub>, x′ = x − x<sub>T</sub>, Y′ = Y − Y<sub>T</sub>, X′ = X − X<sub>T</sub>'), _kT('posun tak vyjde přímo z těžišť a rotace s měřítkem z redukovaných souřadnic')),
            _krok(_kT('Nejmenší čtverce pro a = q·cos θ a b = q·sin θ: a = Σ(Y′y′ + X′x′) / Σ(y′² + x′²), b = Σ(X′y′ − Y′x′) / Σ(y′² + x′²)'), 'a = ' + c.toFixed(8) + ' · b = ' + sn.toFixed(8)),
            _krok(_kT('Měřítko q = √(a² + b²), rotace θ = arctg(b / a)'), 'q = ' + q.toFixed(7) + ' (' + (((q - 1) * 1e6) >= 0 ? '+' : '') + ((q - 1) * 1e6).toFixed(1) + ' ppm) · θ = ' + fmtGon(th / GON) + ' gon'),
            _krok(_kT('Posun: t<sub>Y</sub> = Y<sub>T</sub> − (a·y<sub>T</sub> − b·x<sub>T</sub>), t<sub>X</sub> = X<sub>T</sub> − (b·y<sub>T</sub> + a·x<sub>T</sub>)'), 't<sub>Y</sub> = ' + _f3(T.y) + ' · t<sub>X</sub> = ' + _f3(T.x)),
            _krok(_kT('Opravy na identických bodech v = transformované − dané; m<sub>0</sub> = √(Σv² / (2n − 4))'), m0 != null ? 'm<sub>0</sub> = ±' + (m0 * 100).toFixed(1) + ' cm' : _kT('2 body = 4 rovnice pro 4 neznámé, žádná kontrola'))
        ];
        const ty = _cv('hm-t-y'), tx = _cv('hm-t-x');
        _hmRes = null;
        if (ty != null && tx != null) {
            const r = tr(ty, tx); const P = { y: T.y + r.y, x: T.x + r.x };
            _hmRes = { name: _cs('hm-name') || 'Transf.', y: P.y, x: P.x };
            out = _row('<b>Převedený bod Y</b>', '<b>' + P.y.toFixed(2) + '</b>') + _row('<b>Převedený bod X</b>', '<b>' + P.x.toFixed(2) + '</b>');
            kroky.push(_krok(_kT('Převod dalšího bodu: Y = a·y − b·x + t<sub>Y</sub>, X = b·y + a·x + t<sub>X</sub>'), 'Y = ' + _f2(P.y) + ' · X = ' + _f2(P.x)));
        }
        document.getElementById('calc-result').innerHTML = _resBox(
            _row('Rotace θ', fmtGon(th / GON) + ' gon') + _row('Měřítko q', q.toFixed(7) + ' (' + (((q - 1) * 1e6) >= 0 ? '+' : '') + ((q - 1) * 1e6).toFixed(1) + ' ppm)')
            + _row('Posun t<sub>Y</sub> / t<sub>X</sub>', _f3(T.y) + ' / ' + _f3(T.x) + ' m')
            + (m0 != null ? _row('Stř. chyba transformace m₀', '±' + (m0 * 100).toFixed(1) + ' cm') : _row('Nadbytečná měření', 'žádná (2 body = bez kontroly)'))
            + resRows + (out ? '<hr style="border-color:rgba(255,255,255,0.12); margin:8px 0;">' + out : ''))
            + _postupHtml(kroky, _kT('Měřítko q blízké 1 a malé opravy = identické body sedí. Velká oprava na jednom bodě = špatně určený nebo přehozený bod.'))
            + (_hmRes ? _saveBtnHtml("calcSavePoint(_hmRes.name, _hmRes.y, _hmRes.x); this.innerText=_kT('Uloženo ✓'); this.disabled=true;") : '');
    } catch (e) { _calcErr(e); }
}

// ============================================================
// VEDECKA KALKULACKA (bezne vypocty + funkce; uhly v ° / gon / rad)
// Vstup je ciste tlacitkovy (pole tokenu), takze vyraz nikdy neobsahuje volny text uzivatele.
let _sciTokens = [];
let _sciAngle = 'gon';        // 'deg' | 'gon' | 'rad'
let _sciJustEval = false;
let _sciError = false;
let _sciHist = [];

function renderCalc_sci(body) {
    _sciTokens = []; _sciJustEval = false; _sciError = false;
    const k = (call, label, cls) => `<button class="sci-key${cls ? ' ' + cls : ''}" onclick="${call}">${label}</button>`;
    body.innerHTML = `
        <div class="sci-angle" id="sci-angle">
            <button data-m="deg" onclick="sciSetAngle('deg')">stupně °</button>
            <button data-m="gon" onclick="sciSetAngle('gon')">gony</button>
            <button data-m="rad" onclick="sciSetAngle('rad')">rad</button>
        </div>
        <div class="sci-hist" id="sci-hist"></div>
        <div class="sci-display"><div class="sci-expr" id="sci-expr">0</div><div class="sci-res" id="sci-res">&nbsp;</div></div>
        <div class="sci-pad sci-fn">
            ${k("sciFunc('sin(')", 'sin')}${k("sciFunc('cos(')", 'cos')}${k("sciFunc('tan(')", 'tan')}${k("sciDel()", '⌫', 'sci-warn')}
            ${k("sciFunc('asin(')", 'asin')}${k("sciFunc('acos(')", 'acos')}${k("sciFunc('atan(')", 'atan')}${k("sciClear()", 'C', 'sci-warn')}
            ${k("sciFunc('√(')", '√')}${k("sciFunc('ⁿ√(')", 'ⁿ√')}${k("sciPost('^2')", 'x²')}${k("sciPost('^(−1)')", 'x⁻¹')}
            ${k("sciFunc('ln(')", 'ln')}${k("sciFunc('log(')", 'log')}${k("sciTok('^')", 'xⁿ')}${k("sciTok(',')", ',')}
            ${k("sciTok('π')", 'π')}${k("sciTok('e')", 'e')}${k("sciTok('(')", '(')}${k("sciTok(')')", ')')}
        </div>
        <div class="sci-pad sci-num">
            ${k("sciTok('7')", '7')}${k("sciTok('8')", '8')}${k("sciTok('9')", '9')}${k("sciTok('÷')", '÷', 'sci-op')}
            ${k("sciTok('4')", '4')}${k("sciTok('5')", '5')}${k("sciTok('6')", '6')}${k("sciTok('×')", '×', 'sci-op')}
            ${k("sciTok('1')", '1')}${k("sciTok('2')", '2')}${k("sciTok('3')", '3')}${k("sciTok('−')", '−', 'sci-op')}
            ${k("sciTok('0')", '0')}${k("sciTok('.')", '.')}${k("sciTok('^')", '^')}${k("sciTok('+')", '+', 'sci-op')}
        </div>
        <button class="btn btn-blue sci-eq" onclick="sciEquals()">=</button>`;
    sciSetAngle(_sciAngle);
    _sciRender();
    _sciHistRender();
}

function sciSetAngle(m) {
    _sciAngle = m;
    const wrap = document.getElementById('sci-angle');
    if (wrap) wrap.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.getAttribute('data-m') === m));
}

// po '=' dalsi cislice/funkce zacne novy vyraz; operator pokracuje z vysledku
function _sciAfterEval(isOperator) {
    if (!_sciJustEval) return;
    if (_sciError || !isOperator) _sciTokens = [];
    _sciJustEval = false; _sciError = false;
    const res = document.getElementById('sci-res'); if (res) res.innerHTML = '&nbsp;';
}

function _sciIsDigit(t) { return t.length === 1 && t >= '0' && t <= '9'; }
function _sciValueEnd(t) {
    if (!t) return false;
    if (t === ')' || t === 'π' || t === 'e' || t === '^2') return true;
    return /^-?\d*\.?\d+$/.test(t);   // cislice nebo cele cislo z vysledku
}
function _sciValueStart(t) {
    return t === '(' || t === 'π' || t === 'e' || t === '√(' || (t.length > 1 && t.charAt(t.length - 1) === '(');
}
// vlozi nasobeni jen kde je implicitni (2π, 3sin(, )(, )2) — ne mezi cislice jednoho cisla
function _sciMaybeMult(t) {
    if (!_sciTokens.length) return;
    const L = _sciTokens[_sciTokens.length - 1];
    const tDigit = _sciIsDigit(t) || t === '.';
    let mult = false;
    if (_sciValueStart(t) && _sciValueEnd(L)) mult = true;
    else if (tDigit && (L === ')' || L === 'π' || L === 'e' || L === '^2')) mult = true;
    if (mult) _sciTokens.push('×');
}
function sciTok(t) { _sciAfterEval('+−×÷^'.indexOf(t) >= 0); _sciMaybeMult(t); _sciTokens.push(t); _sciRender(); }
function sciFunc(t) { _sciAfterEval(false); _sciMaybeMult(t); _sciTokens.push(t); _sciRender(); }
function sciPost(t) { _sciAfterEval(true); _sciTokens.push(t); _sciRender(); }
function sciDel() { _sciJustEval = false; _sciTokens.pop(); _sciRender(); }
function sciClear() {
    _sciTokens = []; _sciJustEval = false; _sciError = false;
    const res = document.getElementById('sci-res'); if (res) res.innerHTML = '&nbsp;';
    _sciRender();
}
function _sciRender() {
    const ex = document.getElementById('sci-expr');
    if (ex) ex.innerText = _sciTokens.length ? _sciTokens.join('') : '0';
}

function _sciFmt(n) {
    if (typeof n !== 'number' || !isFinite(n)) return 'Error';
    let r = Math.round(n * 1e10) / 1e10;
    if (Object.is(r, -0)) r = 0;
    let s = String(r);
    if (s.indexOf('e') >= 0 || s.indexOf('E') >= 0) s = r.toFixed(10).replace(/\.?0+$/, '');
    return s;
}

// prevede tokenovy vyraz na JS a vyhodnoti; trig respektuje zvolenou jednotku uhlu
function _sciEval(expr) {
    const f = _sciAngle === 'gon' ? (Math.PI / 200) : (_sciAngle === 'rad' ? 1 : (Math.PI / 180)); // jednotka -> rad
    const g = _sciAngle === 'gon' ? (200 / Math.PI) : (_sciAngle === 'rad' ? 1 : (180 / Math.PI));  // rad -> jednotka
    const js = expr
        .replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-')
        .replace(/π/g, '(PI)').replace(/e/g, '(E)')
        .replace(/ⁿ√/g, 'nroot').replace(/√/g, 'sqrt').replace(/\^/g, '**').replace(/%/g, '/100');
    const ctx = {
        PI: Math.PI, E: Math.E,
        sin: x => Math.sin(x * f), cos: x => Math.cos(x * f), tan: x => Math.tan(x * f),
        asin: x => Math.asin(x) * g, acos: x => Math.acos(x) * g, atan: x => Math.atan(x) * g,
        sqrt: Math.sqrt, ln: Math.log, log: x => Math.log(x) / Math.LN10, abs: Math.abs,
        nroot: (n, x) => (x < 0 && Math.abs(n % 2) === 1) ? -Math.pow(-x, 1 / n) : Math.pow(x, 1 / n)
    };
    const names = Object.keys(ctx);
    const fn = new Function(...names, 'return (' + js + ');');
    return fn(...names.map(n => ctx[n]));
}

function sciEquals() {
    if (!_sciTokens.length) return;
    const res = document.getElementById('sci-res');
    let val;
    try { val = _sciEval(_sciTokens.join('')); } catch (e) { val = NaN; }
    const out = _sciFmt(val);
    if (out === 'Error') {
        if (res) res.innerText = 'Chyba výrazu';
        _sciError = true; _sciJustEval = true;
        return;
    }
    if (res) res.innerText = '= ' + out;
    _sciHist.unshift(out); if (_sciHist.length > 12) _sciHist.pop(); _sciHistRender();
    _sciTokens = [out];
    _sciJustEval = true; _sciError = false;
    _sciRender();
}

// styly vedecke kalkulacky (injektovane, at se nesaha do style.css)
(function () {
    const st = document.createElement('style');
    st.textContent = `
        .sci-angle { display:flex; gap:5px; margin-bottom:6px; }
        .sci-angle button { flex:1; padding:5px 4px; border-radius:8px; border:1px solid var(--glass-border); background:rgba(255,255,255,0.05); color:var(--text-color); font-size:calc(11.5px * var(--ag-font-scale, 1)); font-weight:600; cursor:pointer; }
        .sci-angle button.active { background:var(--accent); color:#04211c; border-color:var(--accent); }
        .sci-display { background:rgba(0,0,0,0.28); border:1px solid var(--glass-border); border-radius:10px; padding:6px 10px; margin-bottom:6px; }
        .sci-expr { font-family:var(--font-mono,monospace); font-size:calc(17px * var(--ag-font-scale, 1)); font-weight:600; text-align:right; overflow-x:auto; white-space:nowrap; }
        .sci-res { font-family:var(--font-mono,monospace); font-size:calc(12.5px * var(--ag-font-scale, 1)); text-align:right; color:var(--accent); margin-top:2px; overflow-x:auto; white-space:nowrap; min-height:14px; }
        .sci-pad { display:grid; grid-template-columns:repeat(4,1fr); gap:5px; margin-bottom:5px; }
        .sci-key { padding:7px 4px; border-radius:9px; border:1px solid var(--glass-border); background:rgba(255,255,255,0.06); color:var(--text-color); font-size:calc(14px * var(--ag-font-scale, 1)); font-weight:600; cursor:pointer; transition:filter 0.12s ease, transform 0.06s ease; }
        .sci-key:active { transform:scale(0.95); }
        .sci-fn .sci-key { font-size:calc(11.5px * var(--ag-font-scale, 1)); padding:6px 3px; background:rgba(255,255,255,0.03); }
        .sci-key.sci-op { background:rgba(59,130,246,0.18); color:#bcd7ff; }
        .sci-key.sci-warn { background:rgba(239,68,68,0.16); color:#ff9d9d; }
        .sci-eq { margin-top:0; padding:8px; font-size:calc(15px * var(--ag-font-scale, 1)); }
        .sci-hist { display:none; gap:5px; overflow-x:auto; white-space:nowrap; margin-bottom:6px; }
        .sci-hchip { flex:0 0 auto; padding:4px 9px; border-radius:8px; border:1px solid var(--glass-border); background:rgba(255,255,255,0.05); color:var(--text-color); font-family:var(--font-mono,monospace); font-size:calc(12.5px * var(--ag-font-scale, 1)); cursor:pointer; }
    `;
    document.head.appendChild(st);
})();


// ============================================================
// HISTORIE vedecke kalkulacky (#7), PREVODNIK (#3), REDUKCE DELKY (#4)

function _sciHistRender() {
    const el = document.getElementById('sci-hist'); if (!el) return;
    if (!_sciHist.length) { el.innerHTML = ''; el.style.display = 'none'; return; }
    el.style.display = 'flex';
    el.innerHTML = _sciHist.map(v => `<button class="sci-hchip" onclick="sciRecall('${v}')">${v}</button>`).join('');
}
function sciRecall(v) {
    _sciAfterEval(false);
    if (_sciTokens.length && _sciValueEnd(_sciTokens[_sciTokens.length - 1])) _sciTokens.push('×');
    _sciTokens.push(String(v));
    _sciRender();
}

// ---------- 3) PREVODNIK SOURADNIC (S-JTSK / WGS84 / UTM 33N) ----------
function renderCalc_prevod(body) {
    body.innerHTML = `<label style="margin-top:0;">Zdrojový systém</label>
        <select id="pv-src" onchange="pvSrcChanged()">
            <option value="sjtsk">S-JTSK (Y, X)</option>
            <option value="wgs">WGS84 (šířka, délka)</option>
            <option value="utm">UTM 33N (E, N)</option>
        </select>
        <div style="display:flex; gap:8px; margin-top:8px;">
            <div style="flex:1;"><label id="pv-la" style="margin-top:0;">Y</label><input type="text" inputmode="decimal" autocomplete="off" id="pv-a"></div>
            <div style="flex:1;"><label id="pv-lb" style="margin-top:0;">X</label><input type="text" inputmode="decimal" autocomplete="off" id="pv-b"></div>
        </div>
        <button class="btn btn-blue" style="margin-top:14px;" onclick="calcPrevod()">Převést</button><div id="calc-result"></div>`;
    pvSrcChanged();
}
function pvSrcChanged() {
    const s = document.getElementById('pv-src').value;
    const la = document.getElementById('pv-la'), lb = document.getElementById('pv-lb');
    const a = document.getElementById('pv-a'), b = document.getElementById('pv-b');
    if (s === 'sjtsk') { la.innerText = 'Y [m]'; lb.innerText = 'X [m]'; a.placeholder = '740000'; b.placeholder = '1043000'; }
    else if (s === 'wgs') { la.innerText = 'Šířka N [°]'; lb.innerText = 'Délka E [°]'; a.placeholder = '50.08'; b.placeholder = '14.42'; }
    else { la.innerText = 'Easting [m]'; lb.innerText = 'Northing [m]'; a.placeholder = '458000'; b.placeholder = '5548000'; }
}
function calcPrevod() {
    try {
        const s = document.getElementById('pv-src').value;
        const a = _cv('pv-a'), b = _cv('pv-b');
        if (a == null || b == null) throw 'Vyplň obě souřadnice.';
        proj4.defs('UTM33N', '+proj=utm +zone=33 +datum=WGS84 +units=m +no_defs');
        let lat, lng;
        if (s === 'sjtsk') { const c = sjtskToLatLng(Math.abs(a), Math.abs(b)); lat = c.lat; lng = c.lng; }
        else if (s === 'wgs') { lat = a; lng = b; }
        else { const w = proj4('UTM33N', 'EPSG:4326', [a, b]); lng = w[0]; lat = w[1]; }
        if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw 'Souřadnice jsou mimo rozsah.';
        // S-JTSK z GeoCore (jediný autoritativní převod, hlídá pořadí os).
        // UTM je jiný systém, ten GeoCore neřeší a zůstává na proj4.
        if (!(window.GeoCore && GeoCore.toSJTSK)) throw 'Geodetické jádro se nenačetlo — zkus appku spustit znovu.';
        const sj = GeoCore.toSJTSK(lat, lng);
        const utm = proj4('EPSG:4326', 'UTM33N', [lng, lat]);
        document.getElementById('calc-result').innerHTML = _resBox(
            _row('<b>S-JTSK Y</b>', '<b>' + agFmtM(sj.y) + '</b>') + _row('<b>S-JTSK X</b>', '<b>' + agFmtM(sj.x) + '</b>')
            + _row('WGS84 šířka', lat.toFixed(7) + ' °') + _row('WGS84 délka', lng.toFixed(7) + ' °')
            + _row('UTM 33N E', utm[0].toFixed(2) + ' m') + _row('UTM 33N N', utm[1].toFixed(2) + ' m'));
    } catch (e) { _calcErr(e); }
}

// ---------- 4) REDUKCE DELKY DO S-JTSK (meritkove zkresleni Krovaka) ----------
// Meritkovy faktor numericky: 1000 m v rovine S-JTSK / skutecna elipsoidalni delka na Besselu.
function _sjtskScale(Y, X) {
    proj4.defs('BESSEL_LL', '+proj=longlat +ellps=bessel +no_defs');
    proj4.defs('KROVAK_ND', '+proj=krovak +lat_0=49.5 +lon_0=24.83333333333333 +alpha=30.28813972222222 +k=0.9999 +x_0=0 +y_0=0 +ellps=bessel +units=m +no_defs');
    const ll1 = proj4('KROVAK_ND', 'BESSEL_LL', [-Y, -X]);
    const ll2 = proj4('KROVAK_ND', 'BESSEL_LL', [-Y, -(X + 1000)]);
    const a = 6377397.155, f = 1 / 299.15281285, e2 = f * (2 - f);
    const ecef = (lon, lat) => {
        const la = lat * Math.PI / 180, lo = lon * Math.PI / 180;
        const Nr = a / Math.sqrt(1 - e2 * Math.sin(la) * Math.sin(la));
        return [Nr * Math.cos(la) * Math.cos(lo), Nr * Math.cos(la) * Math.sin(lo), Nr * (1 - e2) * Math.sin(la)];
    };
    const p1 = ecef(ll1[0], ll1[1]), p2 = ecef(ll2[0], ll2[1]);
    const dTrue = Math.hypot(p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]);
    return 1000 / dTrue;
}
function renderCalc_redukce(body) {
    body.innerHTML = `<p style="font-size:calc(12px * var(--ag-font-scale, 1)); opacity:0.75; margin:0 0 4px;">Změřenou vodorovnou délku zredukuje do roviny S-JTSK podle měřítkového zkreslení Křováka v dané poloze (−10 až +14 cm/km napříč ČR). Pro krátké úlohy zanedbatelné, pro dlouhé pořady zásadní.</p>`
        + _ptFld('rd-p', 'Poloha (kdekoli v oblasti měření)')
        + _fld('rd-d', 'Změřená vodorovná délka [m]', 'nepovinné — pro přepočet')
        + `<button class="btn btn-blue" style="margin-top:14px;" onclick="calcRedukce()">Spočítat</button><div id="calc-result"></div>`;
}
function calcRedukce() {
    try {
        const P = _getPt('rd-p', 'polohu');
        const m = _sjtskScale(P.y, P.x);
        const cmkm = (m - 1) * 100000;
        const dm = _cv('rd-d');
        let dRow = '';
        if (dm != null) dRow = _row('<b>Délka v S-JTSK</b>', '<b>' + (dm * m).toFixed(3) + ' m</b>') + _row('Oprava délky', ((dm * m - dm) * 1000).toFixed(1) + ' mm');
        document.getElementById('calc-result').innerHTML = _resBox(
            _row('Měřítkový faktor m', m.toFixed(7))
            + _row('Délkové zkreslení', (cmkm >= 0 ? '+' : '') + cmkm.toFixed(1) + ' cm/km')
            + dRow)
            + _postupHtml([
                _krok(_kT('Křovákovo zobrazení je konformní, ale ne délkojevné: na základní kartografické rovnoběžce m = 1, mezi ní a okrajem −10 až +14 cm/km. Měřítko se určuje numericky jako poměr 1 km v rovině k témuž oblouku na Besselově elipsoidu.'), 'm = ' + m.toFixed(7)),
                _krok(_kT('Zkreslení v cm/km: (m − 1) · 100 000'), (cmkm >= 0 ? '+' : '') + cmkm.toFixed(1) + ' cm/km'),
                dm != null ? _krok(_kT('Délka v rovině S-JTSK: s<sub>JTSK</sub> = s<sub>měřená</sub> · m'), _f3(dm) + ' · ' + m.toFixed(7) + ' = ' + _f3(dm * m) + ' m') : _krok(_kT('Zadej měřenou délku a dopočte se s<sub>JTSK</sub> = s · m'), null)
            ], _kT('Pozor na pořadí: nejdřív redukce z nadmořské výšky na elipsoid (−s·H/R), teprve pak zkreslení zobrazení.'));
    } catch (e) { _calcErr(e); }
}


// ============================================================
// FOTO-DOKUMENTACE U BODU (#2)
// K bodu lze pripojit az 3 fotky (kamera/galerie) + poznamku; fotku lze opatrit
// poloprusvitnou sipkou k hrebu. Ulozeno v IndexedDB pod 'doc_<idBodu>' (per zakazka),
// takze se to veze i v plne zaloze. Karta bodu se rozsiruje obalenim showDetails.

function loadPointDoc(id) {
    return _idbGet(getStoreKey('doc_' + id)).then(s => { try { return s ? JSON.parse(s) : null; } catch (e) { return null; } });
}
function savePointDoc(id, doc) { _pointDocsCache = null; return _idbSet(getStoreKey('doc_' + id), JSON.stringify(doc)); }
function deletePointDoc(id) { _pointDocsCache = null; return _idbDel(getStoreKey('doc_' + id)); }
// HROMADNE nacteni poznamek/fotek vsech bodu zakazky — jeden pruchod IndexedDB
// misto jednoho dotazu na radek. Cache se zahazuje pri kazdem zapisu/smazani.
let _pointDocsCache = null, _pointDocsProj = null;
function loadAllPointDocs() {
    const proj = getStoreKey('doc_');
    if (_pointDocsCache && _pointDocsProj === proj) return Promise.resolve(_pointDocsCache);
    if (typeof idbGetByPrefix !== 'function') return Promise.resolve({});
    return idbGetByPrefix(proj).then(raw => {
        const out = {};
        Object.keys(raw || {}).forEach(id => { try { out[id] = _normalizeDoc(JSON.parse(raw[id])); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'kalkulacka:loadAllPointDocs'); } });
        _pointDocsCache = out; _pointDocsProj = proj;
        return out;
    }).catch(() => ({}));
}
window.loadAllPointDocs = loadAllPointDocs;
function _pdEsc(s) { return (window.AG && AG.esc) ? AG.esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
// sjednoti stary format {photo} na novy {photos:[...]}
function _normalizeDoc(doc) {
    if (!doc) return doc;
    if (!Array.isArray(doc.photos)) doc.photos = doc.photo ? [doc.photo] : [];
    delete doc.photo;
    return doc;
}
// zmensi obrazek na max px a vrati JPEG dataURL
function _photoToDataUrl(img, max) {
    max = max || 1280;
    let w = img.width, h = img.height;
    if (w >= h && w > max) { h = Math.round(h * max / w); w = max; }
    else if (h > w && h > max) { w = Math.round(w * max / h); h = max; }
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    cv.getContext('2d').drawImage(img, 0, 0, w, h);
    try { return cv.toDataURL('image/jpeg', 0.72); } catch (e) { return null; }
}

function renderPointDoc(id) {
    const view = document.getElementById('pd-view'); if (!view) return;
    loadPointDoc(id).then(doc => {
        if (document.getElementById('pd-view') !== view) return; // karta se mezitim prekreslila
        _normalizeDoc(doc);
        const photos = (doc && doc.photos) ? doc.photos : [];
        const note = (doc && doc.note) ? doc.note : '';
        let h = '';
        if (photos.length) {
            h += '<div class="pd-thumbs">';
            photos.forEach((src, i) => {
                h += `<div class="pd-thumb"><img src="${src}" onclick="viewPhotoFull('${id}',${i})">`
                    + `<button class="pd-th-edit" onclick="editPhoto('${id}',${i})" title="Šipka"><svg class="icon"><use href="#i-edit"/></svg></button>`
                    + `<button class="pd-th-del" onclick="removePointPhoto('${id}',${i})" title="Odebrat">✕</button></div>`;
            });
            h += '</div>';
        }
        if (note) h += `<div class="pd-note">${_pdEsc(note)}</div>`;
        if (!photos.length && !note) h = '<div class="pd-empty">Zatím bez fotky a poznámky.</div>';
        view.innerHTML = h;
        const addBtn = document.getElementById('pd-add-btn');
        if (addBtn) addBtn.style.display = (photos.length >= 3) ? 'none' : '';
    });
}

function onPointPhoto(ev) {
    const file = ev.target.files && ev.target.files[0]; ev.target.value = '';
    const id = activePointIdForModal;
    if (file && id) pridejFotkuBodu(id, file);
}
// v452: fotka k bodu odkudkoli (karta, Mé body, Než odjedeš, hlášení úřadu); vrací Promise<bool>
function pridejFotkuBodu(id, file) {
    return new Promise(hotovo => {
        const chyba = (t) => { agInfo(t); hotovo(false); };
        const reader = new FileReader();
        reader.onerror = () => chyba('Fotku se nepodařilo zpracovat.');
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                const dataUrl = _photoToDataUrl(img);
                if (!dataUrl) { chyba('Fotku se nepodařilo zpracovat.'); return; }
                loadPointDoc(id).then(doc => {
                    doc = _normalizeDoc(doc || {});
                    if (doc.photos.length >= 3) { chyba('Maximálně 3 fotky na bod.'); return; }
                    doc.photos.push(dataUrl); doc.t = Date.now();
                    return savePointDoc(id, doc).then(v => {
                        if (v == null) { chyba('Fotka se neuložila, v telefonu nejspíš došlo místo.'); return; }
                        renderPointDoc(id); hotovo(true);
                    });
                }).catch(() => chyba('Fotku se nepodařilo zpracovat.'));
            };
            img.onerror = () => chyba('Soubor není platný obrázek.');
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    });
}
// otevře foťák a fotku uloží k bodu; volat přímo z klepnutí
window.agVyfotBod = function (id, cb) {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = 'image/*'; i.setAttribute('capture', 'environment'); i.className = 'ag-foto-vstup'; i.style.display = 'none';
    i.addEventListener('change', () => { const f = i.files && i.files[0]; i.remove(); if (f) pridejFotkuBodu(id, f).then(ok => { if (ok && cb) cb(); }); });
    document.querySelectorAll('.ag-foto-vstup').forEach(x => x.remove());
    document.body.appendChild(i); i.click();
};

function removePointPhoto(id, idx) {
    loadPointDoc(id).then(doc => {
        _normalizeDoc(doc);
        if (!doc || !doc.photos || idx < 0 || idx >= doc.photos.length) return;
        doc.photos.splice(idx, 1);
        if (!doc.photos.length && !doc.note) { deletePointDoc(id).then(() => renderPointDoc(id)); return; }
        savePointDoc(id, doc).then(() => renderPointDoc(id));
    });
}

function viewPhotoFull(id, idx) {
    loadPointDoc(id).then(doc => {
        _normalizeDoc(doc);
        const src = (doc && doc.photos) ? doc.photos[idx || 0] : null;
        if (!src) return;
        let v = document.getElementById('photo-viewer');
        if (!v) { v = document.createElement('div'); v.id = 'photo-viewer'; v.className = 'photo-viewer'; v.onclick = () => v.remove(); document.body.appendChild(v); }
        v.innerHTML = `<button class="pv-close" onclick="document.getElementById('photo-viewer').remove()">✕</button><img src="${src}">`;
    });
}

// poznamka: vlastni modal (NE prompt — ten na mobilu blokuje a sekne se z nej kamera)
function editPointNote() {
    const id = activePointIdForModal; if (!id) return;
    loadPointDoc(id).then(doc => {
        doc = _normalizeDoc(doc || {});
        let ov = document.getElementById('note-modal'); if (ov) ov.remove();
        ov = document.createElement('div'); ov.id = 'note-modal'; ov.className = 'modal-overlay'; ov.style.zIndex = '100051'; ov.style.display = 'flex';
        ov.innerHTML = `<div class="modal-content"><h3 style="color:var(--accent); margin-top:0;">Poznámka k bodu</h3>
            <textarea id="note-ta" rows="4" placeholder="Stabilizace, popis, číslo náčrtu…"></textarea>
            <div class="row-buttons">
                <button class="btn btn-secondary" onclick="document.getElementById('note-modal').remove()">Zrušit</button>
                <button class="btn btn-primary" id="note-save">Uložit</button>
            </div></div>`;
        document.body.appendChild(ov);
        const ta = document.getElementById('note-ta'); ta.value = doc.note || ''; ta.focus();
        document.getElementById('note-save').onclick = () => {
            const v = ta.value.trim(); ov.remove();
            doc.note = v; doc.t = Date.now();
            if (!doc.note && (!doc.photos || !doc.photos.length)) { deletePointDoc(id).then(() => renderPointDoc(id)); return; }
            savePointDoc(id, doc).then(() => renderPointDoc(id));
        };
    });
}

// ---------- editor fotky: poloprusvitna sipka k hrebu ----------
let _peState = null;
function editPhoto(id, idx) {
    loadPointDoc(id).then(doc => {
        _normalizeDoc(doc);
        const src = (doc && doc.photos) ? doc.photos[idx] : null;
        if (!src) return;
        const img = new Image();
        img.onload = () => {
            let ov = document.getElementById('photo-editor'); if (ov) ov.remove();
            ov = document.createElement('div'); ov.id = 'photo-editor'; ov.className = 'photo-editor';
            ov.innerHTML = `<div class="pe-hint">Táhni prstem od kraje k hřebu — vznikne poloprůhledná šipka.</div>
                <canvas id="pe-canvas"></canvas>
                <div class="pe-bar">
                    <button class="pe-btn" onclick="_peClear()">Smazat šipku</button>
                    <button class="pe-btn pe-cancel" onclick="_peClose()">Zrušit</button>
                    <button class="pe-btn pe-save" onclick="_peSave()">Uložit</button>
                </div>`;
            document.body.appendChild(ov);
            const cv = document.getElementById('pe-canvas');
            cv.width = img.naturalWidth; cv.height = img.naturalHeight;
            _peState = { id: id, idx: idx, img: img, cv: cv, ctx: cv.getContext('2d'), arrow: null, drawing: false };
            _peRedraw();
            const getXY = (ev) => {
                const r = cv.getBoundingClientRect();
                const t = (ev.touches && ev.touches[0]) ? ev.touches[0] : ev;
                return { x: (t.clientX - r.left) * (cv.width / r.width), y: (t.clientY - r.top) * (cv.height / r.height) };
            };
            cv.addEventListener('pointerdown', (ev) => { ev.preventDefault(); const p = getXY(ev); _peState.arrow = { x1: p.x, y1: p.y, x2: p.x, y2: p.y }; _peState.drawing = true; _peRedraw(); });
            cv.addEventListener('pointermove', (ev) => { if (!_peState || !_peState.drawing) return; ev.preventDefault(); const p = getXY(ev); _peState.arrow.x2 = p.x; _peState.arrow.y2 = p.y; _peRedraw(); });
            cv.addEventListener('pointerup', () => { if (_peState) _peState.drawing = false; });
            cv.addEventListener('pointercancel', () => { if (_peState) _peState.drawing = false; });
        };
        img.src = src;
    });
}
function _peRedraw() {
    const s = _peState; if (!s) return;
    s.ctx.drawImage(s.img, 0, 0);
    if (s.arrow) _peDrawArrow(s.ctx, s.arrow, Math.max(s.cv.width, s.cv.height));
}
function _peDrawArrow(ctx, a, dim) {
    const dx = a.x2 - a.x1, dy = a.y2 - a.y1; const len = Math.hypot(dx, dy); if (len < 4) return;
    const w = Math.max(4, dim / 90); const head = w * 4.5; const ang = Math.atan2(dy, dx);
    ctx.save();
    ctx.globalAlpha = 0.6;                 // poloprusvitne — at je videt, co je za sipkou
    ctx.strokeStyle = '#ff2d2d'; ctx.fillStyle = '#ff2d2d';
    ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(255,255,255,0.9)'; ctx.shadowBlur = w * 1.3;   // bila kontura pro citelnost
    const bx = a.x2 - Math.cos(ang) * head * 0.8, by = a.y2 - Math.sin(ang) * head * 0.8;
    ctx.beginPath(); ctx.moveTo(a.x1, a.y1); ctx.lineTo(bx, by); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(a.x2, a.y2);
    ctx.lineTo(a.x2 - head * Math.cos(ang - 0.45), a.y2 - head * Math.sin(ang - 0.45));
    ctx.lineTo(a.x2 - head * Math.cos(ang + 0.45), a.y2 - head * Math.sin(ang + 0.45));
    ctx.closePath(); ctx.fill();
    ctx.restore();
}
function _peClear() { if (_peState) { _peState.arrow = null; _peRedraw(); } }
function _peClose() { const ov = document.getElementById('photo-editor'); if (ov) ov.remove(); _peState = null; }
function _peSave() {
    const s = _peState; if (!s) return;
    if (!s.arrow) { _peClose(); return; }
    let dataUrl; try { dataUrl = s.cv.toDataURL('image/jpeg', 0.72); } catch (e) { agInfo('Uložení se nezdařilo.'); return; }
    const id = s.id, idx = s.idx;
    loadPointDoc(id).then(doc => {
        _normalizeDoc(doc);
        if (doc && doc.photos && doc.photos[idx] != null) {
            doc.photos[idx] = dataUrl; doc.t = Date.now();
            savePointDoc(id, doc).then(() => { _peClose(); renderPointDoc(id); });
        } else { _peClose(); }
    });
}

// obohaceni polozky v prehledu „Mé body": poznamka + miniatura fotky z foto-dokumentace.
// Vola ji renderManageList (grafika.js) pres hook decoratePointItem — kdyz modul chybi, nic se nedeje.
function decoratePointItem(item, pt, preloadedDoc) {
    if (!item || !pt || !pt.id) return;
    // preloadedDoc = uz nactene z loadAllPointDocs(); jinak (jednotlivy radek) dotaz zvlast
    const p = (preloadedDoc !== undefined) ? Promise.resolve(preloadedDoc) : loadPointDoc(pt.id);
    p.then(doc => {
        _normalizeDoc(doc);
        if (!doc || !item.isConnected) return;
        if (doc.note) {
            // poznamka do hledaciho indexu radku — v seznamu ji jde najit
            try { if (item.dataset.mngText != null && typeof agFold === 'function') item.dataset.mngText += ' ' + agFold(doc.note); } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'kalkulacka:decoratePointItem'); }
            const n = document.createElement('div');
            n.className = 'cp-note';
            n.textContent = doc.note;
            const coords = item.querySelector('.cp-coords');
            if (coords && coords.nextSibling) item.insertBefore(n, coords.nextSibling); else item.appendChild(n);
        }
        if (doc.photos && doc.photos.length) {
            const img = document.createElement('img');
            img.className = 'cp-thumb';
            img.src = doc.photos[0];
            img.alt = 'Fotka bodu';
            img.addEventListener('click', () => viewPhotoFull(pt.id, 0));
            item.appendChild(img);
        }
    });
}

// rozsireni karty bodu o sekci foto-dokumentace (bez zasahu do grafika.js)
(function () {
    if (typeof showDetails !== 'function') return;
    const _orig = showDetails;
    showDetails = function (pt, distance) {
        _orig(pt, distance);
        const body = document.getElementById('det-body'); if (!body) return;
        const sec = document.createElement('div');
        sec.className = 'point-doc';
        sec.innerHTML = `<div class="pd-head">Foto-dokumentace</div>
            <div class="pd-view" id="pd-view"></div>
            <div class="pd-actions">
                <label class="pd-btn" id="pd-add-btn"><svg class="icon"><use href="#i-camera"/></svg> Vyfotit / vybrat<input type="file" accept="image/*" capture="environment" style="display:none;" onchange="onPointPhoto(event)"></label>
                <button class="pd-btn" onclick="editPointNote()"><svg class="icon"><use href="#i-edit"/></svg> Poznámka</button>
            </div>`;
        body.appendChild(sec);
        renderPointDoc(pt.id);
    };
})();

// export bodu (JSON) vc. foto-dokumentace
(function () {
    window.exportPoints = async function () {
        if (typeof persistentCustomPoints === 'undefined' || persistentCustomPoints.length === 0) return agInfo('Nemáš žádné body.');
        const out = [];
        for (const pt of persistentCustomPoints) {
            const o = Object.assign({}, pt);
            try { const doc = await loadPointDoc(pt.id); _normalizeDoc(doc); if (doc && ((doc.photos && doc.photos.length) || doc.note)) o.doc = doc; } catch (e) { self.AG && AG.swallow(e, 'kalkulacka:1263'); }
            out.push(o);
        }
        // ⚠ #9 TICHÁ PAST: tenhle exportPoints PŘEBÍJÍ ten z js/logika.js (načítá se
        // po něm), takže oprava cesty ven musí být i tady — jinak by byla za běhu
        // neúčinná. „data:" URL na iOS Safari nestáhne nic; jediná spolehlivá cesta
        // je systémový list sdílení (window.agShareOrDownload, js/sdilet-soubor.js).
        const nazev = `moje_body_${activeProjectId}.json`;
        const blob = new Blob([JSON.stringify(out)], { type: 'application/json;charset=utf-8' });
        if (typeof window.agShareOrDownload === 'function') {
            return window.agShareOrDownload(blob, nazev, 'application/json')['catch'](function (e) {
                window.AG && AG.swallow && AG.swallow(e, 'kalkulacka:exportPoints');
                return 'fail';
            });
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = nazev;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) { self.AG && AG.swallow(e, 'kalkulacka:1282'); } }, 1500);
    };
})();

// import bodu (JSON/CSV) je sjednocen v logika.js: importPoints() -> window.addImportedPoints()
// (jeden zdroj vkladani vc. dedup podle cisla+lat+lng a obnovy foto-dokumentace).

// pri smazani vlastniho bodu uklidit i jeho foto-dokumentaci (jen kdyz user potvrdil)
(function () {
    if (typeof window.deleteCustomPoint !== 'function') return;
    const _origDel = window.deleteCustomPoint;
    // ⚠⚠ #27 POJISTKA PROTI DVOJIMU OBALENI. kos.js i journal.js ji davno maji,
    // tenhle obal ji nemel — a pritom je LAZY (index.html: type="ag/lazy"), takze
    // jeho druhe nacteni (nebo rucni vyvolani modulu) by foto-dokumentaci mazalo
    // dvakrat a cely retez prodlouzilo o dalsi patro.
    if (_origDel._docWrapped) return;
    window.deleteCustomPoint = function (id) {
        const before = (typeof persistentCustomPoints !== 'undefined') ? persistentCustomPoints.length : 0;
        // MUSI predat CELE arguments, ne jen id. deleteCustomPoint bere druhy argument
        // skipConfirm a tenhle obal ho driv zahazoval. Obal lezi v retezu
        // (kos -> undo -> kalkulacka -> journal -> logika), takze hromadne smazani
        // 30 bodu se ptalo 30x, i kdyz panel Body ma jedno spolecne potvrzeni.
        // Od zavedeni in-app dialogu je to jeste horsi: funkce se po potvrzeni vola
        // znovu pres window.deleteCustomPoint(id, true), takze zahozeny priznak
        // = nekonecna smycka dialogu a bod se nesmaze vubec.
        const ret = _origDel.apply(this, arguments);
        // v451: s košem žijí fotky dál 30 dní spolu se záznamem (js/kos.js smazFotky)
        if (typeof persistentCustomPoints !== 'undefined' && persistentCustomPoints.length < before && !window.AGKos) { try { deletePointDoc(id); } catch (e) { self.AG && AG.swallow(e, 'kalkulacka:1308'); } }
        return ret;
    };
    // ⚠⚠ #27 PRENOS PRIZNAKU OBALENI. Tenhle obal je v retezu NEJZEVNEJSI (nacita se
    // az z odkladane vrstvy, tedy po kos.js, undo.js i journal.js). Kdyz priznaky
    // predchozich obalu nezdedi, ZMIZI VSECHNY naraz — zmereno v prohlizeci po startu:
    // Object.keys(window.deleteCustomPoint) filtrovane na /Wrapped$/ vracelo prazdne
    // pole, takze pojistky kose, undo i zurnalu byly za behu mrtve a kdokoli dalsi
    // mohl obalit podruhe (dvojity zaznam v kosi, dvojity zapis do zurnalu, u
    // in-app dialogu i nekonecna smycka potvrzovani).
    try { for (const k in _origDel) { if (/Wrapped$/.test(k)) window.deleteCustomPoint[k] = _origDel[k]; } } catch (e) { window.AG && AG.swallow && AG.swallow(e, 'kalkulacka:wrapDelete'); }
    window.deleteCustomPoint._docWrapped = true;
})();

// styly foto-dokumentace
(function () {
    const st = document.createElement('style');
    st.textContent = `
        .point-doc { margin-top: 14px; border-top: 1px solid var(--glass-border); padding-top: 12px; }
        /* Ztlumeni BARVOU, ne opacity: venkovni rezim prebiji tokeny, ale pres
           opacity nema jak sahnout — na slunci pak tenhle text spadne pod normu. */
        .pd-head { font-size: calc(12px * var(--ag-font-scale, 1)); font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--text-muted, #9aa1ac); margin-bottom: 8px; }
        .pd-empty { font-size: calc(13px * var(--ag-font-scale, 1)); color: var(--text-faint, #6b727d); font-style: italic; padding: 2px 0 10px; }
        .pd-thumbs { display: flex; gap: 8px; margin-bottom: 8px; }
        .pd-thumb { position: relative; flex: 1 1 0; min-width: 0; }
        .pd-thumb img { width: 100%; height: 88px; object-fit: cover; border-radius: 10px; display: block; }
        .pd-th-edit, .pd-th-del { position: absolute; top: 5px; width: 26px; height: 26px; border-radius: 50%; border: none; color: #fff; font-size: calc(13px * var(--ag-font-scale, 1)); line-height: 1; cursor: pointer; display: flex; align-items: center; justify-content: center; }
        .pd-th-edit { left: 5px; background: rgba(0,0,0,0.55); }
        .pd-th-del { right: 5px; background: rgba(239,68,68,0.82); }
        .pd-note { font-size: calc(14px * var(--ag-font-scale, 1)); line-height: 1.4; background: rgba(255,255,255,0.05); border-radius: 10px; padding: 9px 12px; margin-bottom: 8px; white-space: pre-wrap; word-break: break-word; }
        .pd-actions { display: flex; gap: 8px; }
        .pd-btn { flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 11px; border-radius: 12px; border: 1px solid var(--glass-border); background: rgba(255,255,255,0.06); color: var(--text-color); font-size: calc(14px * var(--ag-font-scale, 1)); font-weight: 600; cursor: pointer; }
        .pd-btn:active { transform: scale(0.97); }
        #note-modal textarea { width: 100%; resize: vertical; background: rgba(0,0,0,0.25); border: 1px solid var(--glass-border); border-radius: 10px; color: var(--text-color); padding: 10px; font-size: calc(15px * var(--ag-font-scale, 1)); font-family: inherit; box-sizing: border-box; }
        .photo-viewer { position: fixed; top: 0; left: 0; right: 0; height: var(--app-vh, 100dvh); z-index: 100050; background: rgba(0,0,0,0.92); display: flex; align-items: center; justify-content: center; padding: 16px; }
        .photo-viewer img { max-width: 100%; max-height: 92%; border-radius: 8px; }
        .photo-viewer .pv-close { position: absolute; top: 16px; right: 16px; width: 44px; height: 44px; border-radius: 50%; background: rgba(255,255,255,0.16); color: #fff; border: none; font-size: calc(20px * var(--ag-font-scale, 1)); cursor: pointer; }
        .photo-editor { position: fixed; top: 0; left: 0; right: 0; height: var(--app-vh, 100dvh); z-index: 100060; background: rgba(0,0,0,0.95); display: flex; flex-direction: column; align-items: center; justify-content: center; }
        .photo-editor .pe-hint { color: #fff; font-size: calc(13px * var(--ag-font-scale, 1)); padding: 10px 16px; opacity: 0.85; text-align: center; }
        .photo-editor canvas { max-width: 100%; max-height: calc(100% - 130px); touch-action: none; border-radius: 6px; }
        .photo-editor .pe-bar { display: flex; gap: 8px; padding: 14px; width: 100%; max-width: 480px; box-sizing: border-box; }
        .photo-editor .pe-btn { flex: 1; padding: 12px 6px; border-radius: 12px; border: 1px solid rgba(255,255,255,0.25); background: rgba(255,255,255,0.1); color: #fff; font-size: calc(14px * var(--ag-font-scale, 1)); font-weight: 600; cursor: pointer; }
        .photo-editor .pe-save { background: var(--accent); color: #04211c; border: none; }
    `;
    document.head.appendChild(st);
})();
