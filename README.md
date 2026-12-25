# Pinball 3D: Riffgewitter · Rotorsturm · Erdabwehr

**Deutsch** | [English](#english)

Drei 3D-Flippertische für Handy und Browser, ein Spiel von [Echomotion](https://echomotion.ai). Die Tische sind in Blender gebaut, Physik und Regeln in JavaScript geschrieben, alle Klänge werden live synthetisiert.

Online spielen: https://riffgewitter.netlify.app

## Die Tische

| | Riffgewitter | Rotorsturm | Erdabwehr |
|---|---|---|---|
| Thema | Hard Rock, Blitz und Feuer | Vietnam 1968, Rettungsflieger | Außerirdische greifen die Erde an |
| Herzstück | Chrom-Schädel mit Kugelsperre, Pin-up Roxy | Versenkter Stahlhelm startet Missionen, Helipad mit Hubschrauber | Mutterschiff mit Traktorstrahl, Kampfroboter mitten auf der Angriffsachse |
| Besonderheiten | Setlist mit fünf Songs, Backstage-Tourbus, Plattenteller, Mikrofonständer, Lichttraverse | Cu-Chi-Tunnel unter Glas mit Mini-Flipper, M16-Weiche, Alarmstufe Rot | Zwei sich kreuzende Rampen, Panzerstellung, Laserbatterie, Untertassen-Formation |
| Ebenen | Dachbühne aus Acryl mit zwei Mini-Flippern über den Trommeln | Helipad oben, Tunnel unter Glas | Schwebendes Kommandodeck mit zwei Mini-Flippern |
| Ziele / Bahnen | R-O-C-K / A-M-P | Sterne / S-O-S | E-R-D-E / U-F-O |

**Entdeckungen:** Jeder Tisch versteckt sechs Geheimnisse. Das Startmenü zeigt nur Hinweise, jeder Fund bringt 25.000 Punkte und bleibt in der Sammlung auf dem Gerät (`localStorage`).

Alle Texte gibt es auf Deutsch und Englisch. Kameraansichten (Spieler, ganzer Tisch, flach, nah, von oben) wechselt der Knopf oben rechts oder die Taste V.

**Mixed Reality (Meta Quest 3):** Im Browser der Quest erscheint im Startmenü „Im Raum spielen (Mixed Reality)“. Der Automat steht dann in Originalgröße in deinem Raum. Trigger oder Finger-Pinch: Flipper. Grip rechts oder A: Abschuss. B oder Grip links: Rütteln. Daumenstick drücken: Tisch vor dir neu platzieren. X: beenden. Geräte ohne Passthrough bekommen „In VR spielen“.

**Credits:** Jedes Gerät startet mit 20 Credits, ein Spiel kostet einen. Danach erscheint der Hinweis auf MultiMate.app. Die Credits liegen nur im Browser-Speicher (`localStorage`).

## Steuerung

| Aktion | Handy | Tastatur |
|---|---|---|
| Linker Flipper | linke Bildschirmhälfte | Pfeil links, A, linke Umschalttaste |
| Rechter Flipper | rechte Bildschirmhälfte | Pfeil rechts, D, rechte Umschalttaste |
| Abschuss | rechts halten, loslassen | Leertaste halten, loslassen |
| Rütteln | Knopf unten in der Mitte | Pfeil hoch, N |
| Kameraansicht | Knopf oben rechts | V |
| Pause | Knopf oben links | P, Esc |

## Selbst bauen

Voraussetzungen: Node.js 20+, Python 3.11+ mit Blender als Modul.

```bash
npm install
```

```bash
pip install bpy shapely fonttools brotli numpy pillow
```

Layout exportieren, Spielfeld-Textur backen, Tisch in Blender bauen (für jeden Tisch `riff`, `rotor`, `alien`):

```bash
node tools/export-layout.mjs alien
```

```bash
python3 blender/bake_playfield.py --table alien
```

```bash
python3 blender/build_table.py --table alien
```

Kontaktschatten für das Spielfeld backen (nach jedem Neubau des Tisches):

```bash
python3 blender/bake_ao.py --table alien
```

Alles bündeln nach `dist/` (Webseite, Einzeldatei `dist/riffgewitter-standalone.html`, Netlify-Konfiguration):

```bash
npm run build
```

Lokal testen:

```bash
npm run serve
```

**Musik:** Die sechs Hintergrundsongs (mit KI erstellt) liegen in `assets/music/`, `npm run build` übernimmt sie in die Jukebox (Taste T wechselt den Song). Weitere `.mp3`-Dateien dort kommen automatisch dazu. In der Einzeldatei fehlen sie, dort spielt der eingebaute Synthesizer-Soundtrack.

**Veröffentlichen:** Den Ordner `dist/` auf einen beliebigen Webspace legen, zum Beispiel Netlify.

## Tests

| Befehl | Prüft |
|---|---|
| `TABLE=alien node tools/sim.mjs 40` | Bot spielt 40 Partien ohne Grafik (Statistik pro Ereignis) |
| `TABLE=alien node tools/stuck.mjs` | Stellen, an denen die Kugel liegen bleibt |
| `TABLE=alien node tools/deck-test.mjs` | Obere Etage: Treffer pro Besuch, Dauer, Hänger |
| `node tools/e2e.mjs alien` | Browser-Test mit echter Grafik, Eingaben und Bot |
| `node tools/xr-test.mjs alien` | Mixed Reality mit emulierter Meta Quest 3 (IWER): Sitzung, Controller, Beenden |
| `node tools/shot.mjs build/shots alien-play` | Screenshot einer Szene |
| `node tools/audio-test.mjs` | Pegel und Fehlerfreiheit aller Klänge |
| `node tools/art-preview.mjs alien build/art --debug` | Spielfeldgrafik als Bild, mit Geometrie-Overlay |

## Aufbau

| Pfad | Inhalt |
|---|---|
| `src/layout*.js` | Tischgeometrie in Millimetern, gemeinsame Quelle für Physik, Blender und Grafik |
| `src/physics.js` | Kugelphysik (1200 Hz), Ebenen, Rampen als Schienen, Scoops, Drehteller |
| `src/game*.js` | Regeln: gemeinsame Basis plus eine Datei pro Tisch |
| `src/deck.js`, `src/finds.js` | Obere Etage (Geometrie und Regeln), versteckte Entdeckungen |
| `src/render.js`, `src/render-alien.js` | three.js-Darstellung, Animationen, Funken, Laser, Blitze |
| `src/render-look.js`, `src/render-extras.js` | Raum, Lackspiegelung, Spiegelkugel, bedruckte Plastiks; Lichtkegel, Publikum, Lagerfeuer, Hologramm |
| `src/playfieldArt.js`, `src/art/` | Spielfeldgrafik, zur Laufzeit gemalt |
| `src/audio.js`, `src/jukebox.js` | Effekte und Musik per WebAudio, Jukebox für eigene Songs |
| `src/dmd.js`, `src/i18n.js` | Punktmatrix-Anzeige, Texte Deutsch und Englisch |
| `src/styles/tokens.css` | Design-Tokens: Farben, Schriften, Abstände je Tisch |
| `blender/` | Modellbibliotheken, Tisch-Zusammenbau, Textur-Bake, Vorschauen |
| `assets/<tisch>/` | Gebaute Tische (`table.glb`), Spielfeld-Untergrund, gemalte Szenen |
| `tools/` | Build, lokaler Server, Simulation, Browser-Tests, Screenshots |

Schriften: Metal Mania, Black Ops One, Orbitron, Barlow, Barlow Condensed (SIL Open Font License).

Impressum: [echomotion.ai/impressum](https://echomotion.ai/impressum) · © 2026 Echomotion GmbH

---

<a id="english"></a>

# Pinball 3D: Riffgewitter · Rotorsturm · Erdabwehr (English)

Three 3D pinball tables for phone and browser, a game by [Echomotion](https://echomotion.ai). The tables are built in Blender, physics and rules are written in JavaScript, and every sound is synthesised live.

Play online: https://riffgewitter.netlify.app

## The tables

| | Riffgewitter | Rotorsturm | Erdabwehr |
|---|---|---|---|
| Theme | hard rock, lightning and fire | Vietnam 1968, rescue pilots | aliens attack Earth |
| Centrepiece | chrome skull with ball lock, pin-up Roxy | sunken steel helmet starts missions, helipad with helicopter | mothership with tractor beam, war robot astride the attack axis |
| Highlights | five-song setlist, backstage tour bus, turntable, mic stand, light truss | Cu Chi tunnel under glass with mini flipper, M16 diverter, red alert | two crossing ramps, tank emplacement, laser battery, saucer formation |
| Levels | acrylic rooftop stage with two mini flippers above the drums | helipad above, tunnel under glass | floating command deck with two mini flippers |
| Targets / lanes | R-O-C-K / A-M-P | stars / S-O-S | E-R-D-E / U-F-O |

**Discoveries:** every table hides six secrets. The start menu only gives hints; each find scores 25,000 points and stays in the collection on the device (`localStorage`).

All text is available in German and English. Camera views (player, full table, low angle, close up, top down) are switched with the button top right or the V key.

**Mixed reality (Meta Quest 3):** in the Quest browser the start menu offers "Play in your room (mixed reality)". The cabinet then stands at full size in your room. Trigger or finger pinch: flippers. Right grip or A: launch. B or left grip: nudge. Click the thumbstick: place the table in front of you again. X: leave. Headsets without passthrough get "Play in VR".

**Credits:** every device starts with 20 credits and a game costs one. After that the game points to MultiMate.app. Credits are kept only in browser storage (`localStorage`).

## Controls

| Action | Phone | Keyboard |
|---|---|---|
| Left flipper | left half of the screen | left arrow, A, left Shift |
| Right flipper | right half of the screen | right arrow, D, right Shift |
| Launch | hold right, release | hold Space, release |
| Nudge | button at the bottom centre | up arrow, N |
| Camera view | button top right | V |
| Pause | button top left | P, Esc |

## Build it yourself

Requirements: Node.js 20+, Python 3.11+ with Blender as a module. Run the commands from the German section in the same order: install, export the layout, bake the playfield texture, build the table in Blender and bake its contact shadows (for each table `riff`, `rotor`, `alien`), then `npm run build` to bundle everything into `dist/`. `npm run serve` serves it locally.

**Music:** the six background songs (made with AI) are in `assets/music/`; `npm run build` adds them to the jukebox (key T skips to the next song). Further `.mp3` files there are picked up automatically. The single-file version leaves them out and plays the built-in synthesised soundtrack.

**Publish:** upload the `dist/` folder to any web host, for example Netlify.

## Tests

See the table in the German section: bot simulation, stuck-ball finder, browser end-to-end test, screenshots, audio check and playfield art preview.

## Structure

See the table in the German section. In short: `src/` is the game (layouts, physics, rules, renderer, art, audio, texts, design tokens), `blender/` builds the 3D tables, `assets/` holds the built tables and textures, `tools/` holds build, server and tests.

Fonts: Metal Mania, Black Ops One, Orbitron, Barlow, Barlow Condensed (SIL Open Font License).

Legal notice: [echomotion.ai/impressum](https://echomotion.ai/impressum) · © 2026 Echomotion GmbH
