# Gestaltung und Bedienung

Vorgabe für Oberfläche und 3D-Bild. Neue Teile richten sich danach.

## Leitbild

Das Werkzeug eines Rennteams, kein Spielautomat. Ruhig, präzise, sachlich. Daten vor Dekoration. Vorbilder: Boxenstand-Software, Porsche- und Polestar-Oberflächen, die Menüs von Gran Turismo 7.

- Höchstens **eine** Hauptaktion je Ansicht. Sie sagt, was als Nächstes sinnvoll ist.
- Jede Funktion hat genau **einen** Ort. Kein Dialog als Sammelschublade.
- Während der Fahrt zeigt der Bildschirm nur, was man beim Fahren braucht.
- Zustände stehen dort, wo sie entstehen: der Akku beim Auto, die Länge bei der Strecke.
- Leere Zustände erklären in einem Satz, was zu tun ist, und bieten es an.

## Begriffe

| Begriff | Bedeutung | Nicht verwenden |
|---|---|---|
| Auto | das Fahrzeug, nie der Automat | Wagen, Gegner |
| Automodus | das Auto fährt selbst | Auto, Pilot, Autopilot |
| Stufe | Ruhig, Zügig, Limit im Automodus | |
| Fahrer | wer ein Auto fährt: Du, Automodus, Handy 1 | |
| Fahrhilfe | Sport, Komfort, Kinder, Aus | |
| Strecke | die gescannte Bahn | Bahn (außer beim Schalter im Auto) |
| Alle anhalten | Notstopp für alle Autos | Stopp allein, wenn mehrere fahren |

Deutsch, du, kurze aktive Sätze, keine Gedankenstriche, keine Ausrufezeichen.

## Aufbau

Zwei Welten: die **Box** (vorbereiten, auswerten) und die **Fahrt** (Vollbild).

**Box**, links eine Leiste mit fünf Bereichen:

1. **Start**: der Weg zum Rennen in vier Schritten: Auto verbinden, Strecke scannen, Autos und Fahrer, Rennen (Mensch gegen Mensch, Mensch gegen Automodus, Automodus gegen Automodus). Erledigte Schritte sind klein und zeigen ihren Zustand, der nächste ist groß mit der Hauptaktion. Ist alles bereit, ist „Fahren“ die Hauptaktion. Nebenbei: „Ohne Auto ausprobieren“.
2. **Autos**: alle Autos in einer Liste, das eigene zuerst. Je Auto Haken, Bild und Modell (öffnet die Galerie), Fahrer, Stufe oder Fahrhilfe, Akku, Zustand, Trennen. **Ein** Knopf „Auto verbinden“: Das erste ist dein Auto, jedes weitere kommt dazu. Daneben das gewählte Auto in 3D. Hier auch „Handy verbinden“ und der gemeinsame Start der Autos mit Haken.
3. **Strecke**: große Karte, Teile, Länge, Zustand der Kalibrierung. Scannen, Kalibrieren, Löschen mit Rückfrage.
4. **Analyse**: die farbige Strecke mit Messwerten, daneben umschaltbar **Werte**, **Runde** und **Abstimmung**.
5. **Einstellungen**: gruppiert, mit einem erklärenden Satz je Eintrag statt Fragezeichen.

**Fahrt**: 3D-Bild über den ganzen Schirm, ohne gescannte Strecke die Instrumente. Oben links zurück zur Box, oben Rundenzeiten, Autoliste (Haken, Platz, Klick setzt dich hinein, feste Reihenfolge) und Karte, unten Tempo, Gang, Gas und Bremse. „Ich fahre / Automodus“ als Umschalter für das Auto, in dem du sitzt, Kamera, Motor, Handy, Runde beenden, Alle anhalten. Daumenregler nur auf Geräten mit Touch oder wenn eingeschaltet, am Rechner stattdessen ein kurzer Hinweis auf die Tasten.

**Alle anhalten** ist überall sichtbar, solange ein Auto fährt. Leertaste geht immer.

## Sicherheit

- Fensterwechsel, verdecktes Fenster und Leertaste halten alle Autos an.
- Wer die Fahrt verlässt, hält das selbst gefahrene Auto an. Autos im Automodus und am Handy fahren weiter.
- Nach jedem Stopp muss der Daumen erst vom Gas.
- Verbindungsverlust nimmt das Gas weg.

## Farben

Werte in `css/theme.css`. Neutrales Graphit, eine Schriftfarbe in drei Stufen, Farbe nur mit Bedeutung:

- **Hauptaktion:** helle Fläche mit dunkler Schrift.
- **Rot** nur für Marke und Anhalten. Nie für „ausgewählt“.
- **Ausgewählt:** hellere Fläche und heller Rand.
- **Grün** bereit, **Gelb** Achtung, **Blau** Information und Gas. Immer mit Wort oder Symbol.
- Autos behalten überall ihre Farbe: Liste, Karte, Reihenfolge, Handy.

Keine Karbonmuster, kein Leuchten, keine Verläufe auf Knöpfen, keine schrägen Knöpfe, keine kursiven Versalien.

## Schrift

Systemschrift für Text (auf Apple SF Pro), Saira Condensed aufrecht für Zahlen und Rundenzeiten, immer mit Ziffern gleicher Breite. Fließtext 15 px, Nebentext 13 px, nie kleiner als 12 px. Überschriften in normaler Schreibweise.

## Maße

Raster 4 px. Abstände 8, 12, 16, 24, 32. Radius 8 für Knöpfe, 12 für Flächen. Haarlinie 1 px. Klickflächen mindestens 36 px, auf Touch 44 px. Bewegung 120 bis 200 ms, nur Deckkraft und Verschieben, aus bei `prefers-reduced-motion`.

Fenster: Rechner ab 1100 px mit beschrifteter Leiste, darunter nur Symbole. Handy quer ab 640 × 300 ohne waagrechtes Scrollen. Tastaturfokus immer sichtbar, Kontrast nach WCAG AA.

## 3D-Bild

Maßstab ist ein aktuelles Rennspiel, gesehen durch eine echte Kamera: gedeckte Farben, glaubhafte Materialien, weiches Licht. Lieber weniger Gegenstände, dafür richtige.

- **Pfeilbanden** bleiben wie bei Carrera HYBRID: außen weiß-blau, innen weiß-rot, Pfeile in Fahrtrichtung. Gealterter Lack, Fugen, Schmutz am Fuß.
- Keine erfundenen Sprüche auf Banden, keine fremden Logos. Wenige ruhige Tafeln mit „HybridX“ und „Carrera HYBRID“.
- Autos: glatte Flächen, Fugen, Glas und Scheinwerfer mit Tiefe, Reifen mit Flanke, Bremsscheiben.
- Cockpit wie in einem GT3: dunkle, matte Flächen, ein lesbares Display, kleine beschriftete Bedienteile. Hände nur, wenn sie überzeugen.
- 60 Bilder je Sekunde auf einem Mac mit M-Chip, auf dem Handy senkt die App selbst die Qualität.
