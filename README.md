# AI Gesture Lab

Runen auf der Handfläche. Ein Fenster in eine andere Welt zwischen deinen Händen. Masken, Hologramme, ein Plasma-Reaktor zum Greifen. Alles nur mit der Webcam: kein Sensor, kein Greenscreen, kein Server. Das Bild verlässt deinen Rechner nicht.

![Runen-Siegel auf beiden Handflächen](docs/vorschau-runen.jpg)

![Das Hand-Fenster, daneben das Code-Terminal](docs/vorschau-fenster.jpg)

Das Lab gibt es in zwei Formen: als **Mac-App** zum Doppelklicken und als **dieses Git** für jeden Rechner mit einem Browser. Beide zeigen dasselbe.

## Starten

### Mac-App

`AI-Gesture-Lab.dmg` von der [Release-Seite](https://github.com/pbmediallc/ai-gesture-lab/releases/latest) laden, öffnen, die App in „Programme“ ziehen, starten. Beim ersten Mal fragt macOS nach der Kamera. Die App ist signiert und von Apple notarisiert und läuft ganz ohne Netz.

Im Menü **Lab** findest du den Start-Assistenten, das Studio, den Kern, den Farbwechsel und den Ordner mit deinen Aufnahmen (`Filme/AI Gesture Lab`).

### Im Browser (Windows, Linux, Mac)

Du brauchst nur Chrome (oder Edge, Safari, Firefox) und einen kleinen lokalen Webserver, weil Kamera und JavaScript-Module nicht von `file://` laufen:

```bash
git clone https://github.com/pbmediallc/ai-gesture-lab.git
cd ai-gesture-lab
python3 -m http.server 8080
```

Dann `http://localhost:8080` öffnen. Statt Python geht jeder andere statische Server, zum Beispiel `npx serve`.

Die Hand-Erkennung (MediaPipe) lädt der Browser beim ersten Start aus dem Netz. Wer ganz ohne Netz arbeiten will, holt sie einmal ins Repo:

```bash
./werkzeug/hole-mediapipe.sh
```

## Der Start-Assistent

![Der Start-Assistent](docs/vorschau-assistent.jpg)

Beim ersten Start führt dich der Assistent in sechs Schritten ins Studio: Kamera erlauben, Hand zeigen, dann die drei Kern-Gesten am echten Bild üben. Jeder Schritt hakt sich selbst ab, sobald die Geste erkannt ist. „Überspringen“ geht jederzeit, im Studio holt ihn der Knopf **ASSISTENT** zurück.

## Die Gesten

| Geste | Was passiert |
|---|---|
| **Faust, dann öffnen** | Eine offene Hand allein zeigt noch nichts. Erst die Faust weckt das Siegel: Beim Öffnen wächst es aus der Handfläche. Je weiter die Finger offen sind, desto größer wird es. Schließt du die Hand, verlischt es. |
| **Handgelenk drehen** | Das Siegel dreht sich mit. Kippst du die Handfläche weg, kippt es. |
| **Pinch mit beiden Händen** | Zwischen den Griffen steht eine Energielinie. |
| **Daumen und Zeigefinger öffnen** (aus dem Pinch heraus, an beiden Händen; die anderen drei Finger eingerollt) | Aus der Linie wächst ein Fenster. Die vier Fingerspitzen sind seine Ecken: Hände auseinander macht es breiter, Daumen und Zeigefinger auseinander höher. Beide wieder pinchen schließt es, eine flach geöffnete Hand auch. |
| **Pinch** (Daumen und Zeigefinger kurz zusammen) | Klick: Kacheln treffen, Karten greifen, den Arc Core packen. |
| **Pinch halten und ziehen** | Regler schieben, Karten und den Arc Core bewegen, im Bereich Sigil in die Luft zeichnen. |
| **Pinch mit beiden Händen** | Zoomen und drehen (Arc Core), Plasma-Band zwischen den Händen. |
| **Offene Hand wischen** | Nächste Karte im Übungsfeld. |
| **Faust kurz halten** | Zurück, Loslassen. |

Es gilt immer: entweder Siegel oder Fenster, nie beides zugleich.

Die Figur im Fenster steht auf dir: Ihre Maske liegt auf deinem Gesicht, ihre Schultern auf deinen. Das Fenster zeigt den Ausschnitt, den du aufziehst.

## Das Studio

![Das Studio mit Menü](docs/vorschau-studio.jpg)

| | |
|---|---|
| ![Zeichen in die Luft zeichnen](docs/studio-sigil.jpg) **Sigil:** Zeichen mit dem Pinch in die Luft zeichnen, Karten greifen und ablegen | ![Plasma-Band](docs/studio-plasma.jpg) **Plasma-Band:** Pinch mit beiden Händen spannt ein Energieband |
| ![Arc Core](docs/studio-core.jpg) **Arc Core:** den Reaktor greifen, mit zwei Händen zoomen und drehen | ![Iron-Man-Welt in Gold](docs/studio-ironman.jpg) **Fenster in Gold:** die Iron-Man-Welt, dein Bild als Hologramm |
| ![Helm, HUD und Repulsoren](docs/studio-helm.jpg) **Ganzes Gesicht:** Helm, Innenhelm-HUD und Repulsoren in den Handflächen | ![Pinch-Boxen mit Optiken](docs/studio-boxen.jpg) **Pinch-Boxen:** verknüpfte Fenster mit eigener Optik, dazu der Blitzbogen |
| ![Holo-Kanten im Fenster](docs/studio-optik.jpg) **Optiken:** acht Looks im Fenster, hier Holo-Kanten | ![Übungsfeld](docs/studio-ueben.jpg) **Üben:** Kacheln treffen, Regler ziehen, Karten wischen |

Fünf Bereiche, oben umschaltbar:

| Bereich | Inhalt |
|---|---|
| **MARVEL AR · PORTAL** | Runen, Hand-Fenster, Masken auf dem Gesicht, acht Optiken im Fenster, Repulsor, Blitzbogen, Innenhelm-HUD, Code-Terminal |
| **ÜBEN** | Übungsfeld für die Griffe: Kacheln treffen, Regler ziehen, Karten wischen |
| **ARC CORE 3D** | Plasma-Reaktor greifen, bewegen, mit zwei Händen zoomen und drehen |
| **SIGIL & PLASMA** | Zeichen in die Luft zeichnen (Kreis, Schleife, Haken, Blitz), Karten greifen und ablegen |
| **KALIBRIERUNG** | Sitzabstand einstellen (FEIN, NORM, WEIT) und die vier Ecken des Schirms anfahren |

### Tasten (im Bereich MARVEL AR)

| Taste | Wirkung |
|---|---|
| `1` – `5` | Maske: Iron Man, Dr. Doom, Iron Man + HUD, Doom + Runen, ohne Maske |
| `F` | Masken-Bereich: nur im Fenster, ganzes Gesicht, halb und halb |
| `Q` / `E` (oder `[` / `]`, Pfeiltasten) | Optik im Fenster: Marvel-Portal, Thermal, Eis-Cyan, Flüssig-Gold, Röntgen, Holo-Kanten, Smaragd, Lupe |
| `P` | Hand-Effekte: alle, nur Portal, Pinch-Boxen, Repulsor, Mandala, Blitz |
| `V` | Visier auf und zu |
| `S` | Hand-Skelett: Hologramm, Vektor, aus |
| `G` | Leuchtrand am Fenster |
| `T` | Code-Terminal ein und aus |
| `+` / `-` | Figur im Fenster größer oder kleiner |
| `↑` / `↓` | Figur im Fenster höher oder tiefer |
| `A` | Soundeffekte |
| `Z` / `C` | letzte Box entfernen / alle Boxen leeren |
| `R` | Aufnahme starten und stoppen (MP4, wo der Browser es kann, sonst WebM) |
| `H` | Menü ausblenden: die Ansicht zum Aufnehmen, ohne Skelett und Beschriftung |
| `Esc` | Menü wieder einblenden |

Die Farbwelt (Cyan oder Gold) wechselst du oben rechts mit **FARBE**.

### Adress-Schalter

`?assistent=1` zeigt den Assistenten immer, `?studio=1` geht direkt ins Studio, `?farbe=gold` startet in Gold, `?modus=core` öffnet einen Bereich (`marvel`, `arena`, `core`, `sigil`, `calibrate`).

## Selber bauen

### Aufbau

| Datei | Inhalt |
|---|---|
| `index.html`, `src/lab.js` | Einstieg: verbindet Sensor, Assistent und Studio |
| `src/assistent.js` | der Start-Assistent |
| `src/thema.js`, `styles/lab.css` | die Farbwelt: zwei CSS-Variablen `--rx-rgb` und `--rx-hi-rgb` |
| `src/studio/sensor.js` | Kamera und Hand-Erkennung, meldet jedes Bild mit 21 Punkten je Hand |
| `src/studio/filter.js` | Glättung und Messwerte einer Hand (Pinch, Spreizung, Faust, Finger) |
| `src/studio/marvelFx.js` | die Effekte: `handOffenheit`, Siegel, Hand-Fenster, Masken, Optiken, Repulsor, Blitz, HUD |
| `src/studio/studio.js` | das Studio mit seinen fünf Bereichen, Tasten und Aufnahme |
| `src/studio/face.js` | Gesichtserkennung für die Masken und die Figur im Fenster |
| `src/studio/handRenderer.js` | die Hologramm-Hand |
| `src/studio/sigil.js` | erkennt in die Luft gezeichnete Zeichen |
| `src/studio/terminal.js` | das Code-Terminal |
| `kern.html`, `src/kern/` | der Kern in drei Dateien, ohne Studio: der kürzeste Weg, den Code zu lesen |
| `mac/` | die Mac-App (Xcode-Projekt, Swift) |
| `werkzeug/` | Hilfen: MediaPipe holen, Bildprobe ohne Kamera, App-Symbol |

Der Kern von allem ist `handOffenheit(lm)` in `src/studio/marvelFx.js`: Aus den 21 Punkten einer Hand berechnet es, wie weit sie offen ist (0 = Faust, 1 = gestreckt). Daran hängt die Größe der Siegel und die Entscheidung, ob das Fenster aufgeht.

In der Browser-Konsole liegt alles unter `window.lab` (`lab.studio`, `lab.sensor`, `lab.assistent`).

### Eigene Welt im Fenster

1. Leg dein Bild in `assets/` (Querformat, etwa 1920 Pixel breit) und trag es in `WELT_SPECS.doom.film` in `src/studio/marvelFx.js` ein.
2. Stell `fokus` auf die Mitte des Gesichts deiner Figur (Anteile 0 bis 1) und `maskeHoehe` auf die Höhe ihres Gesichts im Bild (Anteil der Bildhöhe). Damit steht sie in deiner Größe auf dir.
3. Mit `kopfMass` machst du sie etwas größer oder kleiner als dein Gesicht.

### Eigene Maske

Masken sind PNG-Bilder mit durchsichtigem Hintergrund, von vorn. Trag sie in `MASK_SPECS` ein: `eyeYRatio` ist die Höhe der Augenlinie im Bild, `eyeSpanRatio` der Augenabstand als Anteil der Bildbreite, `widthScale` die Größe auf dem Gesicht. Die Farben `eyeColor`, `accentRgb` und `glowRgb` färben Augen, Rand und Schein.

### Eigener Effekt auf der Hand

`drawHandSuperpowers` in `src/studio/marvelFx.js` bekommt für jede Hand ihre 21 Punkte in Bildschirm-Pixeln. Die Mitte der Handfläche, die Größe der Hand und `offen` sind schon ausgerechnet. Zeichne dort, was du willst, und häng es an `offen`, dann wächst und schrumpft es mit den Fingern. `_drawDoomSiegel` ist die Vorlage.

### Eigene Farbwelt

Ändere in `styles/lab.css` die Werte von `--rx-rgb` (Grundton) und `--rx-hi-rgb` (heller Ton). Oberfläche, Terminal und Effekte ziehen mit.

### Ohne Kamera prüfen

```bash
node werkzeug/bildprobe.mjs --url "http://localhost:8080/index.html?studio=1" --kamera dein-bild.jpg --aus foto.png
```

Das Skript startet Chrome im Hintergrund, gibt ihm dein Bild als Webcam und macht ein Foto. Die Hände im Bild findet die echte Hand-Erkennung, die Effekte sind die echten. So sind die Bilder in diesem README entstanden. Braucht Google Chrome, `ffmpeg` und Node 22 oder neuer.

### Die Mac-App bauen

```bash
./mac/bauen.sh --lokal     # nur bauen, läuft auf deinem Mac
./mac/bauen.sh             # bauen, mit Developer ID signieren, notarisieren, DMG schreiben
```

Braucht Xcode. Zum Signieren und Notarisieren brauchst du ein eigenes Zertifikat „Developer ID Application“ und einen App-Store-Connect-Schlüssel; wie du sie angibst, steht oben im Skript. Die App ist ein Fenster mit einem `WKWebView`, das die Dateien dieses Repos aus dem App-Paket lädt (`mac/GestureLab/`). Ändert sich `mac/project.yml`, erzeugt `xcodegen generate` das Xcode-Projekt neu.

## Tipps

- Licht von vorn auf Gesicht und Hände. Gegenlicht verwirrt die Erkennung.
- Hände auf Brust- bis Kopfhöhe, etwa eine Armlänge vor der Kamera.
- Für Aufnahmen: `H` blendet das Menü aus, `R` schneidet mit.
- Ein Rechner mit Grafikkarte und Chrome läuft am flüssigsten.

## Technik und Rechte

- Der Code steht unter der **MIT-Lizenz** (siehe `LICENSE`, Ausnahmen in `NOTICE`): nutzen, umbauen, weitergeben, alles erlaubt, solange der Lizenztext dabeibleibt.
- Hand- und Gesichtserkennung: [MediaPipe Tasks Vision](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) von Google, Apache 2.0.
- Schriften in `assets/fonts/`: Rajdhani, Share Tech Mono, Orbitron, Noto Sans Runic, alle SIL Open Font License.
- Alles andere ist reines JavaScript auf einem 2D-Canvas, ohne Framework und ohne Build-Schritt.
- `assets/doom.jpg`, `assets/doom-mask.png` und `assets/ironman-mask.png` zeigen Figuren von Marvel. Sie gehören Marvel und sind hier nur Platzhalter zum Ausprobieren. Für alles, was du veröffentlichst, nimm eigene Bilder.

Gebaut von Patrick Bresnigg, PB Media LLC.
