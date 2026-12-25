// What each setting does, one short text per entry. The numbers come from the code that uses them.
import { tr } from './i18n.js';
import { MIN_LAP_MS, START_FINISH } from './laps.js';
import { RETRY_MS } from './car-session.js';
import { AID_PRESETS } from './aids.js';
import { WHEEL_TURN_DEG } from './steer-model.js';
import { GEAR_TOP } from '../sim.js';

const secs = (ms) => String(ms / 1000).replace('.', ',');         // 500 -> 0,5
const tileCode = `0x${[...START_FINISH][0].toString(16).padStart(2, '0')}`;

export const HELP = {
  lang: tr('Gilt für diese Seite. Ein Handy nimmt seine eigene Sprache.'),
  mode: tr('Arcade: Der Gasregler ist das Tempo, Loslassen hält an. Realistisch: Gas ist ein Pedal, das Auto hat {0} Gänge und rollt ohne Gas aus. Bremse im Stand halten legt den Rückwärtsgang ein.', GEAR_TOP.length),
  gearbox: tr('Schalte hoch, bevor die Drehzahl rot wird. Ein Gang, der den Motor überdreht, wird abgelehnt.'),
  shifter: tr('Wischen: Gasdaumen schnell zur Seite, rechts hoch, links runter. H-Schaltung: R geht nur im Stand. Am Rechner schalten Q und E.'),
  realism: tr('Maßstab 1:50 beschleunigt wie ein echter GT3, 0 auf 100 km/h in etwa 3 s. Doppelt schnell macht auf kleinen Strecken mehr Spaß.'),
  track: tr('Das Auto liest die Codes der Carrera-Bahn und hält die Spur. Ausschalten, um frei zu fahren, zum Beispiel auf dem Boden.'),
  assist: tr('So fest hält das Auto die Spur. Stark hält sie auch bei hohem Tempo, Mittel verlässt sie oft, Schwach hilft nur sehr langsam. Der Wert der Original-App hilft kaum.'),
  curveSpeed: tr('Höchstes Tempo in Kurven, in Haarnadeln strenger. Auf einer gescannten Strecke bremst die App schon davor. Fliegt das Auto raus, wähle weniger.'),
  controls: tr('Schieberegler: links Gas und Bremse, rechts lenken. Lenkrad: Eine Vierteldrehung ({0}°) ist voller Einschlag. Neigen: Handy wie ein Lenkrad halten, Bremse links, Gas rechts.', WHEEL_TURN_DEG),
  pads: tr('Automatisch zeigt sie nur auf Geräten mit Touch. Am Rechner fährst du mit Tasten oder Gamepad.'),
  tiltDeg: tr('So weit neigst du für vollen Einschlag. 15° ist nervös, 45° ruhig. Das iPhone fragt einmal nach dem Bewegungssensor.'),
  tiltReset: tr('Halte das Handy, wie du fahren willst, und setze die Mitte. Dieser Winkel ist ab dann geradeaus.'),
  sound: tr('Jedes Automodell hat seinen eigenen Motor, mit Schaltgeräuschen und anderen Autos im Vorbeifahren. Am iPhone schaltet ihn der Stummschalter ab.'),
  volume: tr('Gilt nur für den Motorklang der App.'),
  unit: tr('Für Tacho und Display im Auto.'),
  topSpeed: tr('Der Tacho zeigt ein Tempo im Maßstab: Vollgas ist dieser Wert. Am Fahren ändert er nichts.'),
  camera: tr('Auch während der Fahrt mit C oder dem Kamerasymbol. Nur Instrumente schont schwache Geräte.'),
  daytime: tr('Tageslicht im 3D-Bild.'),
  lights: tr('Scheinwerfer am Auto.'),
  raceLights: tr('Wie bei Rennwagen: Bremslicht beim Verzögern, es blitzt bei hartem Bremsen. Lichthupe dicht hinter einem anderen Auto. Blinken neben der Strecke und in langsamen Runden.'),
  blink: tr('Die Scheinwerfer blinken.'),
  saveLog: tr('Die letzten Minuten mit allen Paketen als Datei, zum Beispiel um einen Dreher zu untersuchen.'),
  remote: tr('Nimmt Befehle von diesem Rechner an (tools/command.mjs), nur bei sichtbarer Seite.'),
  diag: tr('Testseite für das echte Auto: einzelne Befehle, Rohdaten und ein Bericht zum Kopieren. Alles bleibt in diesem Browser.'),
  telemetry: tr('Zuletzt gelesenes Streckenteil und Pakete pro Sekunde zum Auto (↑) und zurück (↓). Etwa 22 im Stand sind normal.'),
  laps: tr('Runden zählen am Teil Start/Ziel (Code {0}), Abstände unter {1} s nicht. In der Fahrt setzt ein Tippen auf die Zeiten sie zurück.', tileCode, MIN_LAP_MS / 1000),
  reconnect: tr('Bricht die Verbindung ab, verbindet die App neu: nach {0} s, dann alle {1} s. Danach bleibt das Gas gesperrt, bis du es kurz loslässt.', RETRY_MS.slice(0, -1).map(secs).join(', '), secs(RETRY_MS.at(-1))),
  stop: tr('Leertaste, Fensterwechsel und verdecktes Fenster halten alle Autos an. Verlässt du die Fahrt, hält dein von Hand gefahrenes Auto an.'),
};
// The driving aids, on the page „Autos“.
export const AID_HELP = tr('Sport: fein um die Mitte, kaum gebremst. Komfort: ruhiger, höchstens {0} % Tempo. Kinder: sehr ruhig, höchstens {1} %. Aus: Alles geht unverändert ans Auto.', AID_PRESETS.comfort.maxGas * 100, AID_PRESETS.kids.maxGas * 100);
