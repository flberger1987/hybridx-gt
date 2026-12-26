# Technik

Für alle, die mitentwickeln oder wissen wollen, wie es funktioniert. Die Anleitung steht in der [README](../README.de.md), das Bluetooth-Protokoll in der [README von HybridX](HybridX-README.md), Regeln für die Oberfläche in [gestaltung.md](gestaltung.md).

**Neue Sprache:** Datei `js/lang/<kürzel>.js` anlegen, Kürzel in `js/i18n.js` und `tools/phone-server.mjs` eintragen. `node tools/texts.mjs <kürzel>` listet die fehlenden Texte. Die Texte stehen im Code auf Deutsch und laufen durch `tr()`.

**Welches Auto?** Das Auto meldet sein Modell nicht über Bluetooth: Der Name enthält nur seine Adresse, und die Geräteinformation ist bei beiden geprüften Autos leer. Findet die App dort doch eine Artikelnummer, wählt sie das Modell selbst. Sonst öffnet sie einmal je Auto eine Galerie mit allen Modellen und merkt sich deine Wahl. Formel-1-Autos fehlen noch.

**Pfeilbanden:** außen weiß-blau, innen weiß-rot, Pfeile in Fahrtrichtung. Außen und innen erkennt die App am Drehsinn der Runde.

**Automodelle:** Die Porsche tragen die Form des Porsche Mission S GT3, die BMW die des M4 GT3. Mustang und Ferrari zeigen einen neutralen GT-Rennwagen, für sie fehlt noch ein frei nutzbares Vorbild. Lackierung und Startnummer folgen dem Carrera-Auto.

**Lizenzen:** Alle Modelle, Bilder und Schriften sind frei lizenziert, die Automodelle unter CC BY 4.0 von toddeppe. Marken- und Formrechte der Hersteller klärt das nicht. Quellen: [assets/README.md](../assets/README.md).

## Was dazugekommen ist

| Teil | Datei | Aufgabe |
|---|---|---|
| Fahrhilfe | `js/aids.js` | Glättet Gas und Lenkung, lässt das Auto ausrollen statt blockieren, bremst rechtzeitig vor Kurven |
| Geometrie | `js/track.js` | Rechnet aus den Teile-Codes die Mittellinie in cm |
| Scan und Ortung | `js/locate.js` | Lernt die Strecke, schätzt danach die Position des Autos |
| Kalmanfilter | `js/motion.js` | Schätzt Position und Tempo zwischen den Teilen, führt das Tempomodell nach |
| Weitere Autos | `js/rivals.js`, `js/autocar.js`, `js/traffic.js` | Fahren selbst oder am Handy und halten Abstand |
| Automodus | `js/pilot.js`, `js/offtrack.js`, `js/slide.js` | Fährt selbst, lernt je Streckenteil, hält an, wenn das Auto die Strecke verlässt |
| Kalibrierfahrt | `js/calibration.js` | Vier Runden mit steigendem Tempo: misst Tempomodell und Länge der Teile |
| Streckenskizze | `tools/sketch.mjs` | Zeichnet eine Strecke als Bild, für die Challenge im README |
| Digitaler Zwilling | `tools/twin.mjs` | Simuliertes Auto mit gemessenen Reifen, probiert Werte vor der echten Fahrt |
| Demo-Auto | `js/demo-car.js` | Simuliertes Auto auf simulierter Strecke |
| 3D-Bild | `js/world.js`, `js/cameras.js`, `js/post.js` | Licht, Schatten, vier Kameras, Schärfentiefe, Bewegungsunschärfe, Filmkurve, Bildqualität (three.js, `vendor/`) |
| Spiegelung | `js/probe.js` | Aufnahme der Umgebung rund um das eigene Auto für Lack, Glas und Felgen, eine Seite je Bild |
| Wolken | `js/scenery/clouds.js` | Rechnet den Wolkenhimmel einmal je Licht, in kleinen Kacheln mit Pausen |
| Rennstrecke | `js/scenery.js`, `js/scenery/` | Asphalt, Curbs, Banden, Gelände, Wald, Gebäude und Himmel, gebaut aus der Geometrie |
| Auto | `js/supercar.js`, `js/gt3.js`, `js/bodies.js`, `js/livery.js`, `tools/cars/` | Karosserie, Räder und Lackierung. Das Werkzeug baut die Dateien aus den Originalmodellen |
| Cockpit | `js/cockpit.js`, `js/cockpit/`, `tools/cabin.mjs` | Innenraum je Marke, Lenkrad, Display, Bild nach hinten |
| Autoansicht | `js/showroom.js`, `js/showcase.js` | Das gewählte Auto zum Drehen unter Start und Autos |
| Vorbereitung | `js/ready.js` | Übersetzt Grafikprogramme und lädt Bilder, ohne die Steuerung anzuhalten |
| Startseite | `js/start.js` | Geführter Weg: Auto, Strecke, Fahrer, wer gegen wen |
| Platz | `js/seat.js`, `js/rivals.js` | In welchem Auto der Fahrer am Rechner sitzt, für Bild, Anzeige, Ton und Steuerung |
| Galerie | `js/gallery.js`, `tools/cars/gallery.mjs` | Modellwahl mit Bildern aus den 3D-Modellen |
| Handy koppeln | `js/pair.js`, `js/phone-sheet.js`, `js/qr.js` | Code für genau ein Auto, Handyfenster in der Fahrt |
| Bildlauf | `js/glide.js` | Glatte Bewegung zwischen den Messungen. Ohne sie stand das Auto auf einem 120-Hz-Schirm in 59 % der Bilder still |
| Ein Tab | `js/one-tab.js` | Nur ein Tab steuert die Autos, ein zweiter fragt und übernimmt |
| Anhalten | `js/safety.js`, `js/drive.js`, `js/finish.js`, `js/ticker.js` | Sanft ausrollen, Runde zu Ende fahren, weiterlaufen bei verdecktem Fenster |
| Ideallinie | `js/linetest.js`, `js/pilot.js` | Messfahrt für die Wirkung der Lenkung |
| Sprachen | `js/i18n.js`, `js/lang/`, `tools/texts.mjs` | Texte auf Deutsch im Code, Übersetzungen je Sprache |
| Bilder der Anleitung | `tools/screenshots.mjs` | Fotografiert die App mit simulierten Autos |
| Rennen | `js/race.js`, `js/race-panel.js`, `js/beep.js` | Aufwärmrunde, Startaufstellung, Ampel, fliegender Start, Wertung |
| Controller | `js/pads.js`, `js/gamepad.js`, `js/input-devices.js` | Xbox, PlayStation, Switch und andere, je Auto einer, mit Vibration |
| Rennlicht | `js/lights.js` | Bremslicht beim Verzögern, blitzt bei hartem Bremsen, Lichthupe, Blinken neben der Strecke und in langsamen Runden |
| Ton | `engine-sound.js`, `js/sound/` | Berechnete Motoren, Getriebe, Reifen, andere Autos im Vorbeifahren |
| Garage | `js/garage.js`, `js/car-pick.js` | 29 Carrera-HYBRID-Autos, merkt sich je Bluetooth-Gerät das Modell |
| Eigenes Auto auf der Strecke | `js/track-panel.js` | Scan, Kalibrierung, Automodus, Bereich Strecke, Befehle von diesem Rechner |
| Box | `js/router.js`, `js/start.js`, `js/car-list.js`, `js/analysis.js`, `js/settings-page.js` | Bereiche, Autoliste, Analyse, Einstellungen |
| Fahrt | `js/drive-view.js`, `js/gauge.js`, `js/lap-panel.js`, `js/input-*.js` | 3D-Bild oder Instrumente, Karte, Reihenfolge, Eingaben |
| Handyseite | `phone.html`, `js/phone.js`, `css/phone.css` | Fernbedienung über WLAN, siehe unten |
| Diagnose | `diag.html`, `js/diag.js`, `css/diag.css` | Messwerte, Handsteuerung einzelner Bytes, Protokoll und Bericht |
| Meldungen | `js/messages.js` | Eine nach der anderen, mit Handlung |
| Gestaltung | `css/theme.css`, `css/app.css`, `css/box.css`, `css/drive.css` | Farben, Schrift, Maße. Regeln in [docs/gestaltung.md](gestaltung.md) |

## Am echten Auto noch zu prüfen

- **Tempo bei Vollgas** (1,51 m/s, Messung von OmegaSim). **Kalibrieren** misst es am eigenen Auto. Der Filter gleicht den Rest an jedem Teil aus.
- **Funkverzug** beim Teilewechsel: mit rund 50 ms angenommen.
- **Querlage** ist aus der Lenkung geschätzt, das Auto meldet sie nicht.
- **Werte der Fahrhilfe** (`AID_PRESETS`, Kurventempo) sind erste Annahmen. Blockieren die Räder noch, `fallRate` senken. Drehen sie durch, `gasRate` senken: Bei 2,2 pro Sekunde rutschte unser Auto von einer Geraden.
- **Sofortstopp** bei Leertaste, **Alle anhalten** oder Fensterwechsel setzt das Gas weiterhin hart auf 0. Dabei können die Räder blockieren.
- **Länge** von Start/Ziel, Boxengasse und Engstelle: wie eine Gerade angenommen.

## Was das Auto meldet

Geprüft an einer Aufzeichnung unseres Autos vom 25.12.2026 (4 Runden, 2.750 Pakete, etwa alle 33 ms, 19 Byte):

| Byte | Inhalt | Beleg |
|---|---|---|
| 1 | Beschleunigung längs, 99 = 1 g, Bremsen positiv | Ausschlag beim Anfahren und Bremsen |
| 2 | Beschleunigung senkrecht, −99 im Stand | Erdanziehung |
| 3 | Beschleunigung quer, links positiv | folgt v²/r mit Korrelation 0,98 |
| 9 | Paketzähler | |
| 10 | Akku, 0 = Motor und Sensoren sind aus | leergefahren am 25.12.2026 |
| 11 | Zähler der Streckenteile | 108 von 108 Übergängen |
| 12 | Streckenteil, 0xFF = nichts gelesen | auf der Bahn in jedem Paket während der Fahrt |
| 14 | wiederholt unseren Gaswert | kein Sensor |
| 15, Bit 3 | Start/Ziel | einmal je Runde |
| **16** | **gemessenes Tempo** in Gasschritten, 1 Schritt = 1,177 cm/s | 59 Geraden |
| 18 | Prüfsumme CRC-8, Polynom 0x31, Start 0xFF, über Byte 0 bis 17 und ein Nullbyte | 47.144 von 47.146 Paketen |

**Mehr als Vollgas:** Unser Vollgas ist Stufe 127, der Funkbefehl reicht aber weiter. Am 25.12.2026 nahm unser Auto Stufe 132, 138 und 144 an und fuhr auf der langen Geraden im Mittel 148, 150 und 161 statt 139 cm/s. Ein Wechsel alle paar Runden zeigt den Gewinn ohne das Lernen: 10,91 s im Mittel mit Stufe 144 (4 Runden) gegen 11,06 s mit 127 (4 Runden), also rund 0,15 s je Runde. Der Preis: Die Räder drehten in 4 von 7 gewerteten Runden mit Stufe 144 auf den Geraden durch, mit 127 in keiner, und das Auto liest öfter ein Teil nicht (nächster Absatz). Die Stufe Limit fährt deshalb von sich aus mit bis zu 144 (seit dem 26.12.2026), Zügig und Ruhig bleiben bei höchstens 127. Der Wert heißt `boost` (1 bis 1,134) und lässt sich für Tests auf den anderen Stufen mit `node tools/command.mjs tune boost=1.05` setzen. Von Hand bleibt es bei 127. Erste Fahrt auf Limit mit 144 (26.12.2026, zweites Auto ohne Ideallinie): zwölf volle Runden ohne Abflug, davon neun gewertet, von 11,46 auf 10,83 s. Einmal drehten die Räder auf der langen Geraden durch, zweimal las das Auto ein Teil nicht und die App fing es ab. Das erste Auto fuhr am selben Tag mit Ideallinie 24 volle Runden ohne Abflug, 20 davon gewertet, von 10,89 auf 10,14 s, und las jedes Teil. An fünf Stellen drehten die Räder kurz durch. Für die letzten Runden stand die Beschleunigung auf 175 statt 170 % und das Bremsen auf 100 statt 95 %: im Mittel 10,19 s in zwei Runden gegen 10,36 s in den zehn Runden vor der ersten Änderung.

**Überlesenes oder zu spät gelesenes Teil:** Bei hohem Tempo liest das Auto ein Teil manchmal zu spät oder gar nicht, und sein Zähler geht trotzdem nur um 1 weiter. In den Aufzeichnungen vom 25.12.2026 kam das über 140 cm/s sechsmal vor: dreimal zu spät (Weg der Räder 77 bis 81 cm, dann 14 cm statt je 42), dreimal gar nicht (88 bis 92 cm, dann ein normales Teil). Die ersten beiden Male, in denen ein Teil ganz fehlte, flog das Auto ab, weil die App ein Teil zu weit hinten rechnete: einmal verlor sie den Platz und senkte das Gas schlagartig, einmal hielt sie es für durchdrehende Räder und bremste erst in der Kurve. Jetzt glaubt sie in diesem Fall den Rädern: `pose().ahead` sagt, wie viel weiter vorn das Auto sein kann, und der Automodus bremst für die langsamste Stelle auf diesem Weg. Der nächste andere Code entscheidet, ob ein Teil fehlt. Gelernt wird aus so einer Runde nichts. Am echten Auto einmal bewährt: Es las das letzte Teil vor einer Wechselkurve nicht, bremste trotzdem und blieb auf der Bahn (107 statt etwa 85 cm/s am Kurveneingang, 0,27 statt 0,20 g zur Seite).

**Leerer Akku:** Nach 25 Minuten, davon gut 14 im Automodus, fiel der Akkuwert von 145 auf 129. Dann schaltete das Auto Motor und Sensoren ab, nur der Funk antwortete weiter: Byte 10 steht auf 0, alle anderen Werte bleiben stehen. Die App warnt ab 15 % (Wert 132, in dieser Fahrt 2,7 Minuten vorher) und meldet den leeren Akku als solchen. Einmal an einem Auto gemessen. Voll zeigt der Akku 149: Mehr kam in keiner Aufzeichnung vor, bei beiden Autos (rund 30 Aufzeichnungen, 25. und 26.12.2026). Die App zeigt dann 100 %. Der Wert sinkt unter Last: Am 26.12.2026 zeigte das zweite Auto im Stand 142, bei Stufe 125 und mehr im Mittel 134 und kurz nach dem Anhalten wieder 139. Auf Limit erscheint die Warnung deshalb früher als bei ruhiger Fahrt.

**Hängender Funkbefehl:** Kommt ein Schreibvorgang nach 300 ms nicht zurück, schickt die App den nächsten. Sonst bliebe der ganze Sendestrom stehen. Am echten Auto noch nicht vorgekommen.

**Abschalten:** Nach genau zehn Minuten Stillstand hat sich unser Auto am 25.12.2026 selbst abgeschaltet, bis dahin kam jedes Paket an. Nach dem Einschalten verbindet die App es von selbst neu.

**Strecke verlassen** (`js/offtrack.js`): Das Auto liest während der Fahrt keinen Code mehr, meldet 0x00, kommt auf kein neues Teil oder liegt nicht auf den Rädern. In der ersten Aufzeichnung gab es keinen Fehlalarm. Ein echter Abflug am 25.12.2026 wurde nach 0,2 s erkannt: Das Auto meldet dann 0x00.

**Automodus** (`js/pilot.js`, Umschalter in der Fahrt oder Taste P, Stufe unter Autos): fährt mit berechnetem Kurventempo und Bremspunkten, wird je sauberer Runde schneller und merkt sich Stellen, an denen das Auto rutscht oder abfliegt. **Stufen:** Zügig ist das am echten Auto erprobte Tempo, etwa neun Zehntel dessen, was die Reifen halten. Ruhig ist deutlich langsamer. Limit beginnt wie Zügig und tastet sich je Runde in kleinen Schritten hoch, dabei kann ein Auto abfliegen. **Wechselkurven:** Folgt auf eine Linkskurve direkt eine Rechtskurve oder umgekehrt, plant jede Stufe dort höchstens 76 cm/s. In den Aufzeichnungen vom 25.12.2026 gab es darunter keinen Abflug in 245 Durchfahrten, über 82 cm/s flog das Auto jedes Mal ab. Die übrigen Kurven dürfen dafür schneller werden als früher, Zügig bis etwa 81, Limit bis etwa 86 cm/s in der Mitte. Misst der Sensor auf einem Teil seitlichen Schub ab 0,19 g, wird es dort nicht mehr schneller, ab 0,24 g langsamer. Jedes Auto merkt sich seine Grenzen je Stufe. Früher begannen Zügig und Limit weit über der Haftgrenze, am 25.12.2026 flogen deshalb beide Autos in der ersten Runde ab. Bremst ein Auto wegen eines anderen, bremst es in Kurven nur sachte. **Ideallinie** (`js/linetest.js`, Analyse, Abstimmung, **Lenkung messen**): Das Auto meldet nicht, wo es quer auf der Bahn steht. Innen ist der Weg durch eine Kurve aber kürzer als außen. Die Messfahrt fährt zwölf ruhige Runden mit etwas Lenkung nach rechts, links und ohne und vergleicht die Radwege. Ist die Wirkung klar, nutzen Zügig (±2 cm) und Limit (±3 cm) eine Ideallinie, sonst bleiben sie in der Mitte. **Gemessen am echten Auto** (25.12.2026, zwölf Runden ohne Abflug): Volle Lenkung verschiebt das Auto um 6,4 ± 0,3 cm. Der Wegunterschied der Kurven lag nach rechts gelenkt bei 21 bis 28 cm, ohne Lenkung bei 48 cm, nach links bei 63 bis 71 cm. **Gefahren** am selben Abend auf Zügig: 25 Runden ohne Abflug, von 11,97 s auf 10,53 s in Runde 17, danach 10,56 bis 10,65 s. Ohne Linie war 10,95 s das Beste. **Limit** direkt danach: 44 Runden ohne Abflug, von 11,82 s auf 10,44 s in Runde 44, meist 10,56 bis 10,70 s, bis der Akku leer war. Mehr als Zügig bringt Limit damit kaum: Auf den Geraden ist es Vollgas, in den Wechselkurven gilt die gemessene Abfluggrenze. Gerechnet blieben noch 0,2 s durch Gas bis Stufe 144, 0,1 s durch 5 % mehr Tempo in den Wechselkurven und 0,08 s durch die neue Obergrenze 1,7 statt 1,63 m/s² in den übrigen Kurven. Die Spurlage meldet das Auto nicht, sie ist nur ein Wunsch an die Lenkung.

**Einfahren:** Nach jedem Start fährt der Automodus die erste Runde mit 90 % und die zweite mit 95 % des geplanten Tempos, erst danach voll. In diesen Runden lernt er nichts dazu. Grund: Am 26.12.2026 startete unser Auto auf Limit mit den Grenzen vom Vorabend und flog in der ersten Kurve ab, mit im Mittel 88 cm/s. Das schnellste Mal, das je gut ging, waren 84 cm/s. Voller Akku, Staub oder neu gesteckte Teile ändern den Halt, das Gelernte gilt deshalb nicht sofort. In der Startaufstellung eines Rennens gilt nur die zweite Stufe, dort ist die Aufwärmrunde schon gefahren. Ruhig bleibt unverändert. Mit dem Einfahren gelang der nächste Start: 75 und 72 cm/s in der ersten Kurve, danach 76 bis 84.

**Mehrere Autos** (`js/rivals.js`, `js/car-list.js`, `js/autocar.js`, `js/traffic.js`, Bereich **Autos**): **Auto verbinden** verbindet zuerst dein Auto, jeder weitere Klick ein weiteres, bis zu fünf. Weitere Autos brauchen die gescannte Strecke. Bei jedem Auto wählst du den Fahrer. Autos mit Haken starten gemeinsam, auch vom Handy aus. Am Rechner steuerst du jedes Auto: in der Fahrt in der Liste anklicken oder unter Autos den Fahrer auf Du stellen. Wechselst du den Platz, fährt ein Auto im Automodus weiter, ein von Hand gefahrenes rollt aus. Jedes Auto hat eine eigene Bluetooth-Verbindung, Ortung und eigenes Lernen. Die Autos halten Abstand zu allen vor ihnen und überholen nicht. Liegt ein Auto neben der Strecke, fahren die anderen langsam. Ist die Position eines Autos unbekannt, ebenso. Ohne Autos: **Ohne Auto ausprobieren** unter Start, danach verbindet derselbe Knopf simulierte Autos. Zwei echte Autos sind schon zugleich gefahren, ein längeres Rennen ist noch nicht erprobt.

**Mit dem Handy fahren** (`phone.html`, `js/phone.js`, `js/phones.js`, `tools/phone-server.mjs`, Knopf **Handy verbinden** unter Autos): Der Rechner hält die Bluetooth-Verbindung, das Handy im selben WLAN schickt Gas und Lenkung. Der Klick öffnet den Zugang und zeigt einen QR-Code. Das Handy zeigt alle Autos. Tippen übernimmt eines. Fährt es gerade selbst, zählt das Handy 3, 2, 1 herunter, dann fährst du. Mit Haken startet das Handy mehrere Autos gemeinsam, beendet ihre Runde oder hält sie an. Wechseln: am Handy oben auf den Namen tippen. Unter Autos wählst du die Fahrhilfe, auch **Kinder**. Schweigt das Handy 0,4 s, geht das Gas weg. Nach jedem Stopp muss der Daumen erst vom Gas. Das App-Fenster am Rechner muss im Vordergrund bleiben. Neigungslenkung geht am Handy nicht, der Browser gibt den Sensor nur an HTTPS-Seiten.

Sicherheit: Der Zugang ist aus, bis du ihn öffnest. Er liegt auf dem nächsten Port (8001), liefert nur die Handyseite aus, nimmt nur Handys mit dem Code an und schließt mit der App oder nach 20 falschen Codes.

**Werte** (`js/telemap.js`, `js/trace.js`, `js/heat.js`, Bereich Analyse oder Taste M): Die Strecke von oben mit der gefahrenen Linie, gefärbt nach Tempo, Gas und Bremse, Querkraft oder Rutschen. Dazu Kräftekreis, Verlauf der letzten 12 s und Werte je Stelle unter dem Mauszeiger. **Farben im 3D-Bild** legt dieselben Farben auf die Strecke in der Fahrt. Die Spurlage meldet das Auto nicht. `js/lane.js` schätzt sie aus Querkraft und Tempo: Der Drehwinkel stimmt in den meisten Kurven auf wenige Grad, der Versatz in cm ist nicht nachgemessen.

**Runde** (`js/lap-view.js`, `js/lapdata.js`, `js/pedal.js`, Bereich Analyse oder Taste R): eine Runde über der Strecke wie in der Telemetrie eines Rennteams. Drei Kurven untereinander mit derselben Achse: Tempo, Gas und Bremsdruck, Abstand zur Vergleichsrunde. Wählbar sind diese, die letzte und die beste Runde. Der Zeiger zeigt die Werte an der Stelle und markiert sie auf der Karte, Pfeile zeigen die Fahrtrichtung, die Liste nennt die fünf Teile, die am meisten Zeit kosten. **Bremsdruck:** Das Auto hat keine eigene Bremse, es bremst, wenn der Motor langsamer drehen soll als die Räder. 0 % heißt, es rollt nur, 100 % sind 28 % Gas unter dem Tempo der Räder.

**Abstimmung** (`js/tuning.js`, Bereich Analyse oder Taste T): Die Kurven zeigen Tempo und Rutschen über der Strecke, auch gegen Plan und beste Runde. Kurventempo, Beschleunigung, Bremsen, Bremsdruck, Höchsttempo, Vorhalt, Rutschgrenze und Ideallinie lassen sich während der Fahrt ändern. **Optimieren** (`js/tuner.js`) probiert je einen Wert, fährt zwei Runden und behält ihn nur, wenn die Runde schneller und ohne Rutschen war. Der Vorhalt von 0,2 s ist an unserem Auto gemessen.

**Bremstest** (`js/braketest.js`, unter Abstimmung): Das Auto bremst auf der längsten Geraden jede Runde stärker, bis es schlingert oder nicht mehr besser verzögert. Der beste Wert wird zum Bremsdruck. Gemessen am 25.12.2026: Ab 28 % Bremsdruck verzögert unser Auto mit höchstens etwa 1,8 m/s². Mehr Druck lässt nur die Räder blockieren. Geschlingert hat es dabei bis 40 % nicht.

**Abstimmung für unsere Strecke** (25 Teile, 10,42 m, gefunden auf der Stufe, die heute Zügig heißt, 25.12.2026): Kurventempo 120 %, Beschleunigung 170 %, Bremsen 95 %, Bremsdruck 28 %, Höchsttempo 125 %, Rutschgrenze 0,16 g. Rundenzeit 11,10 bis 11,22 s statt 12,8 s. Beschleunigung 190 % ist nicht schneller. Kritisch sind die Wechsel von Links auf Rechts nach den langen Geraden (Teil 3 und 16).

**Motorklang** (`engine-sound.js`, `js/sound/`): Ein AudioWorklet berechnet jeden Zylinder in Zündfolge und schickt den Druck durch Krümmer, Lader, Dämpfer und Endrohr. Unter Last steht die Druckfront steil und der Ton wird hart verzerrt, das gibt Obertöne bis etwa 5 kHz. Ohne Gas klingt derselbe Motor dumpf und leise, dazu knallt es in Gruppen. Porsche: Sechszylinder-Boxer bis 9.250/min, BMW: Reihensechser mit zwei Ladern, Mustang: V8 mit Kreuzkurbelwelle, Ferrari: V6 mit zwei Ladern. Dazu Schaltschlag, Zwischengas, Patschen, Getriebeheulen, Reifen und Wind. Im Automodus und in Arcade schaltet der Ton selbst nach dem Tempo, bei Realistisch folgt er den Gängen. Begrenzer von BMW, Mustang und Ferrari sowie Rohrlängen sind angenommen. Lautstärke in den Einstellungen. `node tools/sound.mjs` misst den Klang ohne Lautsprecher: Obertöne, Helligkeit, Lautheit, Spitzen und Rechenzeit. Mit `--wav ordner` und `--png ordner` schreibt es Hörproben und Spektrogramme.

**Was der Automodus voraus kennt:** den Streckenverlauf aus dem Scan und andere verbundene Autos. Hindernisse sieht er nicht, das Auto hat dafür keinen Sensor.

**Live mitlesen** (`js/live.js`, `tools/live.mjs`): `npm start` startet den lokalen Server mit `--live`. Dann schreibt die App jede Fahrt nach `live/`, nur auf diesem Rechner. `node tools/live.mjs` fasst die letzte Fahrt zusammen, mit `--follow` läuft sie mit, mit `--laps` steht je Runde eine Zeile. `node tools/command.mjs` schickt Befehle an die App: `start calm|fast|limit` (mit `all` für alle Autos), `stop`, `tune grip=1.1 lead=0.2`, `forget`, `braketest`. Das geht nur von diesem Rechner, nur bei sichtbarer Seite, und in den Einstellungen lässt es sich mit **Fernsteuerung** abschalten.

## Fahrzeugmodell

Gerechnet aus sechs Aufzeichnungen beider Autos vom 25. und 26.12.2026. Das wahre Tempo folgt nachträglich aus den Teilewechseln und der Längsbeschleunigung, ohne die Räder. So wird ihr Schlupf sichtbar.

- **Reifenkurve** (`GRIP` in `tools/twin.mjs`): Die Kraft wächst mit dem Schlupf, 0,8 g je 100 %. Antrieb höchstens 0,09 g, Bremse höchstens 0,14 g. Mehr Gas oder härteres Bremsen dreht nur die Räder durch oder blockiert sie. Beide Autos verhalten sich gleich.
- **Kurven:** gehalten bis 0,21 g in der Teilmitte, in Wechselkurven bis 0,18 g.
- **Was am meisten bringt** (Rundensimulation): 10 % mehr Haftung in Kurven 0,34 s je Runde, 10 % mehr Antrieb 0,06 s, 10 % mehr Bremse 0,04 s, 10 % mehr Endtempo 0,03 s. Saubere Reifen und eine staubfreie Bahn sind also mehr wert als mehr Gas.
- **Wo Zeit liegt:** in der zweiten von zwei gleichen Kurven (Teil 5 und 9 in der App), je rund 0,15 s. Dort läuft das Auto weit oder die Räder drehen durch, was davon zeigt die Telemetrie nicht.

**Digitaler Zwilling** (`tools/twin.mjs`): Der echte App-Code fährt ein simuliertes Auto mit dieser Reifenkurve. Es liest Teile manchmal zu spät und sein Tempo rauscht wie gemessen. `node tools/twin.mjs brake=1.1 grip=1.25` vergleicht Werte mit den heutigen, bei guter, mittlerer und geringer Haftung. Abgeglichen mit 24 echten Runden: 10,1 bis 10,3 s simuliert, 10,14 bis 10,35 s gefahren. Er kennt nur unsere Strecke und ersetzt keine Fahrt.

**Rauschen im Kalmanfilter** (`wheelNoise`, `R_EDGE` in `js/motion.js`): Das Tempo der Räder zittert mit dem Tempo, 3 cm/s bei 40, 9 cm/s bei 160 cm/s. Der Filter rechnete fest mit 2,5 und folgte jedem Sprung. Der Automodus wechselte dadurch auf der Bremsgeraden zwischen Gas und Bremse. Jetzt kennt der Filter das gemessene Rauschen und glaubt einem Teilewechsel auf 4 cm genau. Nachgespielt an drei Fahrten trifft die Ortung 10 bis 17 % genauer, im Zwilling ist das Gas ein Viertel ruhiger und die Runde rund 0,1 s schneller, ohne Abflug in 60 Fahrten. Am echten Auto bestätigt (26.12.2026): 20 gewertete Runden auf Limit ohne Abflug, beste 9,84 s statt 10,11 s, ab der vierten im Mittel 9,93 statt 10,26 s. Gas und Bremse wechseln zwölf- statt sechzehn- bis achtzehnmal je Runde.

**Verworfen, Schlupf herausrechnen** (26.12.2026): Der Filter zog den Schlupf der Reifen aus dem Radtempo ab. Am echten Auto endete das in der vierten Runde mit einem Abflug: Die Bremse richtete sich nach dem geschätzten Tempo statt nach den Rädern und war zu schwach, das Auto kam mit 125 statt rund 95 cm/s in die Kurve. Auch mit behobener Bremse brachte es im Zwilling nichts.

**Sensoren:** Beschleunigung in drei Achsen, Tempo der Räder, Streckenteil, Akku. Byte 3 ist wirklich Beschleunigung und keine Drehrate: In der Hand gekippt ergeben die drei Achsen zusammen 1 g (1.924 Pakete). Es fehlen Drehrate, Lage quer zur Bahn und Lenkwinkel. Die Bytes 4 bis 8, 13 und 17 waren in 422.000 Paketen immer 0. Einen öffentlichen Teardown haben wir nicht gefunden (26.12.2026). Fotos vom Inneren liegen bei der US-Funkbehörde: https://fccid.io/YFACARHYB51000, noch nicht angesehen.

## Tests

```sh
npm install && npx playwright install chromium
npm test
npm run test:e2e
```

**Bildqualität auf schwachen Geräten:** Bleibt das Bild unter 38 Bildern je Sekunde, fallen nacheinander weg: Bildpunkte, Schärfentiefe, Schatten in Ecken, Bewegungsunschärfe, Kantenglättung, Überstrahlen, Spiegelung. Handys starten ohne Schärfentiefe, Eckschatten und Spiegelung, Rechner ohne Grafikkarte zusätzlich ohne Schatten.

`vendor/three.min.js` ist three.js 0.188.0, gebündelt mit `esbuild tools/three-entry.mjs --bundle --minify --format=esm --outfile=vendor/three.min.js`.
