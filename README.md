# M.E.R.A. AI GESTURE LAB

Steuere deinen Bildschirm mit bloßen Händen. Nur eine Webcam, kein Sensor, kein Greenscreen.

- **Offene Hand:** ein Runen-Siegel auf der Handfläche. Je weiter du die Finger öffnest, desto größer wird es. Schließt du die Hand, verlischt es. Es dreht sich mit dem Handgelenk und kippt mit der Handfläche.
- **Daumen und Zeigefinger beider Hände als Ecken** (die anderen drei Finger eingerollt): Zwischen deinen Händen geht ein Fenster in eine andere Welt auf. Ziehst du die Hände auseinander, wächst es.
- **Code-Terminal (Taste T):** zeigt den Kern des Labors und die Messwerte deiner Hände live.

Alles läuft im Browser auf deinem Rechner. Das Kamerabild verlässt ihn nicht.

## Starten

Die Seite braucht einen lokalen Webserver (Kamera und Module gehen nicht von `file://`):

```bash
python3 -m http.server 8080
```

Dann `http://localhost:8080` in Chrome öffnen, „Kamera starten“ klicken und die Kamera erlauben.

Beim ersten Start lädt die Seite die Hand-Erkennung (MediaPipe) aus dem Netz, danach läuft sie lokal.

## Tasten

| Taste | Wirkung |
|---|---|
| 1 | Fenster zeigt Doom (`assets/doom.jpg`) |
| 2 | Fenster zeigt dich selbst als Hologramm |
| 3 | Fenster zeigt den Thronsaal (`assets/thronsaal.jpg`) |
| T | Code-Terminal ein und aus |
| G | Farbwelt Blau oder Gold |
| R | Aufnahme starten und stoppen (speichert ein Video) |
| H | Bedienleiste ein- und ausblenden |

## Eigene Welt im Fenster

Leg ein eigenes Bild in `assets/` ab (Querformat, etwa 1920 Pixel breit) und trag es in `src/main.js` unter `WELTEN` ein. Mit `fokus` stellst du ein, auf welchen Punkt des Bildes das Fenster schaut (`x` und `y` als Anteil von 0 bis 1).

## Aufbau

| Datei | Inhalt |
|---|---|
| `index.html` | Seite, Bedienleiste, Startbild |
| `src/main.js` | Kamera, Hand-Erkennung, Bildschleife, Tasten, Aufnahme |
| `src/fx.js` | die Effekte: `handOffenheit`, Siegel, Fenster, Hologramm |
| `src/terminal.js` | das Code-Terminal |

Der Kern ist `handOffenheit(lm)` in `src/fx.js`: Aus den 21 Punkten einer Hand berechnet es, wie weit sie offen ist. Daran hängt die Größe der Siegel und die Entscheidung, ob das Fenster aufgeht.

## Tipps

- Licht von vorn auf Gesicht und Hände. Gegenlicht verwirrt die Erkennung.
- Hände auf Brust- bis Kopfhöhe halten, etwa eine Armlänge vor der Kamera.
- Chrome auf einem Rechner mit Grafikkarte läuft am flüssigsten.

## Technik

Hand-Erkennung: [MediaPipe Tasks Vision](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) (Apache 2.0), geladen über jsDelivr. Alles andere ist reines JavaScript auf einem 2D-Canvas, ohne weitere Abhängigkeiten.
