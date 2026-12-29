using Toybox.Attention;
using Toybox.System;
using Toybox.Math;
using Toybox.Application.Storage;

//! Navádění k cíli vibracemi — aby se na hodinky ani na mobil nemuselo koukat.
//!
//!     1× jdeš pryč od bodu (zpátky, doleva, doprava)
//!     2× jdeš k němu šikmo
//!     3× jdeš přímo k němu
//!     dlouze a silně = jsi blízko
//!
//! Počty, interval i vzdálenost „blízko" si člověk nastaví v mobilu
//! (Nastavení → Navigace v kapse) a přijdou sem spolu s cílem. U cíle
//! vybraného přímo na hodinkách platí výchozí hodnoty.
//!
//! ⚠ Směr se bere z CHŮZE (kurz z GNSS), ne z kompasu: kompas na zápěstí se
//! točí s každým máchnutím ruky. Kdo stojí, nemá kurz, a hodinky mlčí.
//!
//! ⚠ Běží jen s otevřenou mapou v aplikaci — stejné omezení jako Blizkost.
module Navadeni {

    const KLIC = "navadeni";

    //! O kolik stupňů se musí úhel dostat přes hranici, než se stav přepne.
    //! Bez toho by chůze přesně po hranici střídala 2× a 3× pořád dokola.
    const HYSTEREZE = 8;

    var _zapnuto = null;
    var _cil = null;              // bod, ke kterému patří stav níž
    var _stav = 0;                // 0 nic, 1 pryč, 2 šikmo, 3 přímo, 4 blízko
    var _kandidat = 0;            // nový stav musí vydržet dva kroky
    var _kdy = 0;                 // kdy se naposled vibrovalo [ms]
    var _dorazil = false;

    function zapnuto() {
        if (_zapnuto == null) {
            var v = Storage.getValue(KLIC);
            _zapnuto = (v == null) ? true : v;
        }
        return _zapnuto;
    }

    function prepni() {
        _zapnuto = !zapnuto();
        Storage.setValue(KLIC, _zapnuto);
        return _zapnuto;
    }

    //! Volá mapa jednou za vteřinu.
    function krok(s, cil) {
        if (cil == null || !zapnuto()) { _cil = null; return; }
        if (s == null || !s.maFix()) { return; }

        if (_cil == null || !_stejny(_cil, cil)) {
            _cil = cil;
            _stav = 0;
            _kandidat = 0;
            _kdy = 0;
            _dorazil = false;
        }

        var d = Geo.vzdalenost(s.lat, s.lon, cil["la"], cil["lo"]);
        var blizko = _volba(cil, "b", 10);
        var stav = 0;

        if (d <= blizko || (_stav == 4 && d <= blizko * 1.3)) {
            stav = 4;
        } else {
            _dorazil = false;
            // kurz platí jen za chůze a jen čerstvý
            if (s.kurz == null || s.rychlost == null || s.rychlost <= 0.8) {
                _kandidat = 0;
                return;
            }
            var az = Geo.azimut(s.lat, s.lon, cil["la"], cil["lo"]);
            var u = Math.toDegrees(Geo.normUhel(az - s.kurz));
            if (u < 0) { u = -u; }
            stav = _podleUhlu(u);
        }

        if (stav != _stav && stav != 4 && _stav != 0) {
            if (_kandidat != stav) { _kandidat = stav; return; }
        }
        _kandidat = 0;

        var novy = (stav != _stav);
        _stav = stav;

        var ted = System.getTimer();
        var interval = (stav == 4) ? 3000 : _volba(cil, "i", 5) * 1000;
        if (!novy && (ted - _kdy) < interval) { return; }

        if (stav == 4) {
            // U bodu už se jednou ohlásilo — dál mlčet, ať hodinky nedrnčí
            // celou dobu, co člověk bod odkopává.
            if (_dorazil) { return; }
            if (d <= 3.0) { _dorazil = true; }
            _kdy = ted;
            _vibruj(3, 100, 700, 100);
            return;
        }

        _kdy = ted;
        var n = 1;
        if (stav == 1) { n = _volba(cil, "p", 1); }
        else if (stav == 2) { n = _volba(cil, "s", 2); }
        else { n = _volba(cil, "r", 3); }
        _vibruj(n, 90, 220, 180);
    }

    //! 25° a 80° jsou stejné meze jako v mobilu (js/navigace-kapsa.js).
    function _podleUhlu(u) {
        var m1 = 25;
        var m2 = 80;
        if (_stav == 3) { m1 += HYSTEREZE; }
        if (_stav == 2) { m1 -= HYSTEREZE; m2 += HYSTEREZE; }
        if (_stav == 1) { m2 -= HYSTEREZE; }
        if (u <= m1) { return 3; }
        if (u <= m2) { return 2; }
        return 1;
    }

    function _stejny(a, b) {
        return a["la"] == b["la"] && a["lo"] == b["lo"];
    }

    //! Nastavení, které přišlo z mobilu s cílem; jinak výchozí hodnota.
    function _volba(cil, klic, vychozi) {
        var v = cil["v"];
        if (v == null || v[klic] == null) { return vychozi; }
        return v[klic];
    }

    //! ⚠ Attention.vibrate bere nejvýš OSM úseků, tedy čtyři pulzy s mezerami.
    function _vibruj(pulzu, sila, delka, mezera) {
        if (pulzu <= 0) { return; }                 // 0 = člověk ten signál vypnul
        if (!(Attention has :vibrate)) { return; }
        var ds = System.getDeviceSettings();
        if (ds == null || !ds.vibrateOn) { return; }
        if (pulzu > 4) { pulzu = 4; }
        var vzor = [];
        for (var i = 0; i < pulzu; i++) {
            if (i > 0) { vzor.add(new Attention.VibeProfile(0, mezera)); }
            vzor.add(new Attention.VibeProfile(sila, delka));
        }
        Attention.vibrate(vzor);
    }
}
