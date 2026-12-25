# HybridX GT

[English](README.md) · **Deutsch**

![Drei Autos kurz nach dem Start, gesehen von hinten](docs/img/hero.jpg)

Fahre deine Carrera-HYBRID-Autos im Browser: mit 3D-Cockpit, Autopilot, Rennen gegeneinander, Handy oder Controller als Fernbedienung. Ohne Konto, ohne Installation einer App.

**Sofort ausprobieren:** <https://flberger1987.github.io/hybridx-gt/> in Chrome oder Edge, auch mit simulierten Autos. Ohne Installation. Nur das Handy als Fernbedienung braucht die App auf deinem eigenen Rechner, siehe unten.

> Hobbyprojekt ohne Verbindung zu Carrera oder zur Stadlbauer Marketing + Vertrieb GmbH. „Carrera“ und „HYBRID“ sind deren Marken. Nutzung auf eigene Verantwortung.

## Das kann es

- **Selbst fahren** mit Tastatur, Touch, Xbox-, PlayStation- oder Switch-Controller
- **Autopilot:** Das Auto scannt deine Strecke, fährt sie allein und wird Runde für Runde schneller
- **Rennen** mit mehreren Autos: Aufwärmrunde, Startaufstellung, Ampel oder fliegender Start, Ergebnis
- **Handy als Fernbedienung:** QR-Code scannen, Auto wählen, losfahren
- **3D-Ansicht** deiner Strecke aus Cockpit, Verfolger, Front oder TV
- **Motorklang** je Marke, Bremslichter und Lichthupe wie im echten Rennen
- **Analyse:** Tempo, Kräfte und Linie farbig auf der Strecke
- **Acht Sprachen:** Deutsch, Englisch, Spanisch, Französisch, Italienisch, Niederländisch, Polnisch, Portugiesisch

| | |
|---|---|
| ![Der Blick aus dem Cockpit](docs/img/cockpit.jpg) | ![Die Galerie mit allen Autos](docs/img/gallery.jpg) |
| Aus dem Cockpit | Dein Auto in der Galerie wählen |
| ![Die Startampel vor der Startaufstellung](docs/img/start.jpg) | ![Tempo farbig auf der Strecke](docs/img/analysis.jpg) |
| Drei, zwei, eins | Wo verlierst du Zeit? |

## Das brauchst du

- Ein Carrera-HYBRID-Auto, für Autopilot und Rennen auch die Strecke
- Einen Rechner mit Bluetooth und **Chrome oder Edge**. Safari und Firefox können kein Web Bluetooth
- [Node.js](https://nodejs.org) ab Version 20, wenn du die App auf deinem Rechner startest

Kein Auto zur Hand? **Ohne Auto ausprobieren** zeigt alles mit simulierten Autos.

## In fünf Schritten zur ersten Runde

1. Lade die neueste Version unter [Releases](https://github.com/flberger1987/hybridx-gt/releases) herunter (Source code, zip) und entpacke sie. Oder nimm die Online-Version und mach mit Schritt 4 weiter.
2. Öffne den Ordner im Terminal und starte die App:

   ```sh
   npm start
   ```

3. Öffne <http://localhost:8000> in Chrome oder Edge.
4. Schalte das Auto ein, schließe die Carrera-App und klicke auf **Auto verbinden**. Wähle in der Galerie dein Modell.
5. Stelle das Auto auf die Strecke und klicke auf **Strecke scannen**. Es fährt eine langsame Runde und liest jedes Teil. Danach: **Fahren**.

![Die Seite Autos mit drei verbundenen Autos](docs/img/cars.jpg)

## Fahren

| | Tastatur | Controller |
|---|---|---|
| Gas, Bremse | Pfeil hoch, runter oder W, S | RT / R2, LT / L2 |
| Lenken | Pfeil links, rechts oder A, D | Linker Stick |
| Schalten (Modus Realistisch) | E, Q | RB / R1, LB / L1 |
| Kamera | C | Y / Dreieck |
| Automodus | P | Menü / Options |
| Anderes Auto | In der Liste anklicken | Steuerkreuz |
| Alle anhalten | Leertaste | Ansicht / Create |

Fährt ein Auto im **Automodus**, übernimmst du es mit Gas oder Bremse. **Runde beenden** lässt es bis vor Start/Ziel fahren und dort halten.

**Fliegt das Auto raus?** Stelle unter **Einstellungen** das Kurventempo auf 70 % und beim Auto die Fahrhilfe auf Komfort oder Kinder. Im Automodus: Stufe **Ruhig**. Saubere Reifen und Streckenteile helfen am meisten.

## Mehrere Autos und Rennen

Die Seite **Start** führt dich Schritt für Schritt hin:

1. Verbinde das erste Auto und scanne die Strecke.
2. Verbinde die weiteren Autos und wähle, wer sie fährt: du, der Automodus, ein Handy oder ein Controller. **Handy** neben einem Auto zeigt einen Code für genau dieses Auto.
3. Wähle, wer gegen wen fährt: Mensch gegen Mensch, Mensch gegen Automodus oder Automodus gegen Automodus.
4. Klicke auf **Rennen starten**.

![Die Startseite mit der Wahl, wer gegen wen fährt](docs/img/way.jpg)

Alle Autos fahren zuerst selbst eine Aufwärmrunde und stellen sich vor Start/Ziel auf. Dann zählt die Ampel herunter. Beim fliegenden Start geht es ohne Halt an der Linie los. Am Ende siehst du Platz, Zeit und beste Runde.

## Mit dem Handy fahren

1. Klicke bei einem Auto auf **Handy koppeln**, oder auf **Handy verbinden** für ein beliebiges Auto, und scanne den Code mit der Kamera des Handys. Handy und Rechner müssen im selben WLAN sein.
2. Tippe auf ein Auto. Fährt es gerade selbst, zählt das Handy 3, 2, 1, dann fährst du.

Links gibst du Gas, rechts lenkst du. Bis zu fünf Handys gehen gleichzeitig. Das App-Fenster am Rechner muss im Vordergrund bleiben, sonst halten alle Autos an.

![Die Fernbedienung auf dem Handy](docs/img/phone.jpg)

## Hilfe

| Problem | Lösung |
|---|---|
| Das Auto erscheint nicht in der Liste | Auto einschalten, Carrera-App schließen, Bluetooth einschalten. Ein Auto nimmt nur eine Verbindung an |
| Der Browser zeigt keine Auswahl | Chrome oder Edge nehmen, nicht Safari, Firefox oder ein eingebettetes Fenster |
| Das Auto schaltet sich ab | Das macht es nach zehn Minuten Stillstand. Einschalten genügt, die App verbindet neu |
| Der Scan findet kein Ende | Teile fest zusammenstecken und abwischen, neu scannen |
| Das Handy findet die Seite nicht | Gleiches WLAN? Firewall fragt beim ersten Mal, erlaube den Zugriff |

## Mitmachen

Fehler und Ideen gehören in die [Issues](https://github.com/flberger1987/hybridx-gt/issues). Wie alles funktioniert, steht in [docs/technik.md](docs/technik.md), Tests laufen mit `npm test` und `npm run test:e2e`.

## Dank und Lizenzen

- Grundlage ist [HybridX](https://github.com/l4ci/HybridX) von Volker Otto. Von dort stammen das Bluetooth-Protokoll und der erste Fahrmodus
- 3D-Modelle von [toddeppe](https://sketchfab.com/toddeppe) (CC BY 4.0), Himmel und Oberflächen von [Poly Haven](https://polyhaven.com) (CC0), Bäume mit [EZ-Tree](https://github.com/dgreenheck/ez-tree), 3D mit [three.js](https://threejs.org). Alle Quellen: [assets/README.md](assets/README.md)
- Der Code steht unter der [MIT-Lizenz](LICENSE)

Automarken und Modellnamen gehören ihren Herstellern und stehen hier nur, damit du dein Auto findest.
