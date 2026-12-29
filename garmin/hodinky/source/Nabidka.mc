using Toybox.WatchUi;
using Toybox.System;

//! Nabídka pod dlouhým stiskem UP. Všechno, co se nevejde na tři tlačítka.
module Nabidka {

    var _mapa = null;

    function otevri(mapa) {
        _mapa = mapa;

        var menu = new WatchUi.Menu2({ :title => "Nabídka" });
        menu.addItem(new WatchUi.MenuItem("Nový bod", "změřit průměrováním", :novy, {}));
        // Značka je schválně hned druhá: sahá se po ní ve spěchu (auto,
        // stanovisko, odbočka) a nemá cenu kvůli ní listovat nabídkou.
        menu.addItem(new WatchUi.MenuItem("Označ tady",
                        "rychlá značka " + Znacka.dalsiCislo(), :znacka, {}));
        // Navigace je i pod tlačítkem START, ale kdo to neví, nenajde ji —
        // v nabídce po ní člověk sáhne sám.
        menu.addItem(new WatchUi.MenuItem("Navigovat k bodu",
                        Body.pocet().toString() + " bodů v okolí", :navigace, {}));
        menu.addItem(new WatchUi.MenuItem("Otočení mapy",
                        (mapa != null && mapa.podleSmeru) ? "podle směru" : "sever nahoře",
                        :otoceni, {}));
        menu.addItem(new WatchUi.MenuItem("Podklad",
                        (mapa != null && mapa.podklad) ? "čáry cest zapnuté" : "vypnutý",
                        :podklad, {}));
        menu.addItem(new WatchUi.MenuItem("Bzučák u bodu",
                        Blizkost.zapnuto() ? "vibruje do 5 m" : "vypnutý", :bzucak, {}));
        menu.addItem(new WatchUi.MenuItem("Navádění vibrací",
                        Navadeni.zapnuto() ? "1× pryč 2× šikmo 3× rovně" : "vypnuté", :navadeni, {}));
        menu.addItem(new WatchUi.MenuItem("Korekce na bodě",
                        Korekce.aktivni() ? Korekce.popis()
                                          : "stoupni si na známý bod", :korekce, {}));
        menu.addItem(new WatchUi.MenuItem("Synchronizovat s mobilem",
                        $.cloud.sparovano()
                            ? ($.cloud.stav.equals("") ? ("zakázka " + $.cloud.zakazka()) : $.cloud.stav)
                            : "nespárováno — ukáže kód do mobilu",
                        :sync, {}));
        menu.addItem(new WatchUi.MenuItem("Vynést body QR kódem",
                        "když není signál", :qrexport, {}));
        menu.addItem(new WatchUi.MenuItem("Legenda", "co která barva znamená", :legenda, {}));
        // U čísel je vidět i to, kolik jich zbývá z bloku rezervovaného při
        // párování — až dojde, začnou se čísla psát s „W", aby se nepotkala
        // s mobilem (viz Body.dalsiCislo), a to je lepší vědět dopředu.
        var zbyva = Body.zbyvaCisel();
        var podCislo = Body.pocet().toString() + " bodů · příští " + Body.dalsiCislo();
        if (zbyva != null) {
            podCislo += (zbyva > 0) ? (" · zbývá " + zbyva.toString()) : " · blok došel";
        }
        menu.addItem(new WatchUi.MenuItem("Číslování bodů", podCislo, :cislo, {}));
        // Smazat jeden jde jen u bodu, ke kterému se zrovna naviguje — je
        // to jediné místo, kde je jasné, o který bod jde, a nedá se splést.
        var c = (mapa != null) ? mapa.cil : null;
        if (c != null) {
            menu.addItem(new WatchUi.MenuItem("Smazat bod " + c["c"], "jen tenhle", :smazJeden, {}));
        }
        menu.addItem(new WatchUi.MenuItem("Smazat všechny body", "nelze vzít zpět", :smazat, {}));

        WatchUi.pushView(menu, new NabidkaDelegate(), WatchUi.SLIDE_UP);
    }

    function mapa() {
        return _mapa;
    }
}


class NabidkaDelegate extends WatchUi.Menu2InputDelegate {

    function initialize() {
        Menu2InputDelegate.initialize();
    }

    function onSelect(item) {
        var id = item.getId();

        if (id == :novy) {
            // Měření se položí NA nabídku, nabídka se nezavírá. Zavřít ji
            // zevnitř vlastního onSelect a hned nato něco otevřít se na
            // některých firmwarech nesnáší; návrat se pak řeší dvojím pop.
            var v = new NovyBodView();
            WatchUi.pushView(v, new NovyBodDelegate(v), WatchUi.SLIDE_UP);

        } else if (id == :znacka) {
            // Bez obrazovky a bez potvrzení — o to tu jde. Odpověď dá
            // podtitulek a vibrace; nabídka zůstane otevřená, takže se dá
            // položit druhá značka hned vedle.
            var jm = Znacka.polozZde();
            if (jm == null) {
                item.setSubLabel("není poloha");
            } else {
                item.setSubLabel("uloženo " + jm + " · další " + Znacka.dalsiCislo());
            }

        } else if (id == :korekce) {
            WatchUi.popView(WatchUi.SLIDE_DOWN);
            KorekceMenu.otevri();

        } else if (id == :otoceni) {
            var m = Nabidka.mapa();
            if (m != null) {
                m.otoceni();
                item.setSubLabel(m.podleSmeru ? "podle směru" : "sever nahoře");
            }

        } else if (id == :podklad) {
            var mp = Nabidka.mapa();
            if (mp != null) {
                mp.podklad = !mp.podklad;
                if (!mp.podklad) { Podklad.zapomen(); }
                item.setSubLabel(mp.podklad ? "čáry cest zapnuté" : "vypnutý");
            }

        } else if (id == :navigace) {
            WatchUi.popView(WatchUi.SLIDE_DOWN);
            Seznam.otevri();

        } else if (id == :bzucak) {
            item.setSubLabel(Blizkost.prepni() ? "vibruje do 5 m" : "vypnutý");

        } else if (id == :navadeni) {
            item.setSubLabel(Navadeni.prepni() ? "1× pryč 2× šikmo 3× rovně" : "vypnuté");

        } else if (id == :sync) {
            // Dokud nejsou hodinky spárované, nemá se co synchronizovat —
            // rovnou se ukáže kód, který se opíše v mobilu.
            if (!$.cloud.sparovano()) {
                WatchUi.pushView(new ParovaniView(), new ParovaniDelegate(), WatchUi.SLIDE_UP);
            } else {
                // Vlastní obrazovka, ne podtitulek: ten se nastaví jednou při
                // stisku a už se neobnoví, takže by tam „stahuji" viselo
                // i dávno po dokončení.
                WatchUi.pushView(new SyncView(), new SyncDelegate(), WatchUi.SLIDE_UP);
            }

        } else if (id == :cislo) {
            var cv = new CisloView();
            WatchUi.pushView(cv, new CisloDelegate(cv), WatchUi.SLIDE_UP);

        } else if (id == :qrexport) {
            var qv = new QrExportView();
            WatchUi.pushView(qv, new QrExportDelegate(qv), WatchUi.SLIDE_UP);

        } else if (id == :legenda) {
            WatchUi.pushView(new LegendaView(), new LegendaDelegate(), WatchUi.SLIDE_UP);

        } else if (id == :smazJeden) {
            var m2 = Nabidka.mapa();
            if (m2 == null || m2.cil == null) { return; }
            // dvojí stisk potvrzuje, stejně jako u mazání všeho
            if (item.getSubLabel().equals("jen tenhle")) {
                item.setSubLabel("ještě jednou START");
            } else {
                Body.smaz(m2.cil["c"]);
                m2.cil = null;
                item.setLabel("Smazáno");
                item.setSubLabel("");
            }

        } else if (id == :smazat) {
            // Druhý stisk potvrzuje — plnohodnotný dialog by tu byl přes
            // ruku a jde o data, která se dají znovu naměřit.
            if (item.getLabel().equals("Smazat všechny body")) {
                item.setLabel("Opravdu smazat?");
                item.setSubLabel("ještě jednou START");
            } else {
                Body.smazVse();
                item.setLabel("Smazat všechny body");
                item.setSubLabel("smazáno");
            }
        }
    }

    function onBack() {
        WatchUi.popView(WatchUi.SLIDE_DOWN);
    }
}
