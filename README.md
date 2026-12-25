# Pinball 3D: Riffgewitter · Rotorsturm · Erdabwehr

**Deutsch** | [English](#english)

Drei 3D-Flippertische für Handy und Browser, ein Spiel von [Echomotion](https://echomotion.ai). Die Tische sind in Blender gebaut, Physik und Regeln in JavaScript geschrieben, alle Klänge werden live synthetisiert.

Online spielen: https://riffgewitter.netlify.app

## Die Tische

Jeder Tisch ist ein eigenes Spiel, nicht nur ein anderes Kleid:

| | Riffgewitter: das Konzert | Rotorsturm: der Rettungsflug | Erdabwehr: die Verteidigung |
|---|---|---|---|
| Thema | Hard Rock, Blitz und Feuer | Vietnam 1968, Rettungsflieger | Außerirdische greifen die Erde an |
| Spielidee | Im Takt spielen: Beim Gitarrensolo laufen Noten auf die Flipper zu | Selbst fliegen: Kugel am Haken, Soldaten bergen, Flak ausweichen, Treibstoff einteilen | Verteidigen: Fünf Angriffswellen rücken physisch das Spielfeld herunter |
| Spielfeld | Klassisch dicht: Schleudern, drei Trommeln, Rampe, Orbits, Plattenteller | Vier Flipper statt Schleudern, Fluss mit Strömung und Booten, zwei Rampen, M16-Weiche, Cu-Chi-Tunnel unter Glas | Offenes Schlachtfeld ohne Rampen und Orbits: Portale in den Wänden, zielbares Panzergeschütz, Kraftfeldkuppeln |
| Kugelrettung | Stagediving: Die Fans tragen die Kugel auf Händen zurück | Der Hubschrauber zieht sie mit der Seilwinde aus der Außenbahn | Drei Energieschilde, die Treffer und Angreifer aushalten müssen |
| Figuren | Sängerin Roxy auf ihrer Showbühne, Chrom-Schädel | Hubschrauber, Dorf, versenkter Stahlhelm | Kampfroboter, Mutterschiff |
| Finale | Zugabe-Multiball nach fünf Songs | Evakuierungs-Multiball | Mutterschiff bei geringer Schwerkraft, dann Gegenschlag |

**Entdeckungen:** Jeder Tisch versteckt sechs Geheimnisse. Das Startmenü zeigt nur Hinweise, jeder Fund bringt 25.000 Punkte und bleibt in der Sammlung auf dem Gerät (`localStorage`).

**Kugelphysik:** Die Kugel ist eine massive Stahlkugel mit Drall, kein Puck. Sie rutscht erst und rollt dann, verliert an Gummi umso mehr Schwung, je härter sie aufprallt, und hüpft nach harten Treffern. Die Flipper haben Masse: Wer sie 26 bis 40 ms vor dem Aufprall hebt, fängt die Kugel tot ab. Eine Gravur auf jeder Kugel macht den Drall sichtbar.

Alle Texte gibt es auf Deutsch und Englisch. Kameraansichten (Spieler, ganzer Tisch, flach, nah, von oben) wechselt der Knopf oben rechts oder die Taste V. Bei Solo, Flug, Tunnel und Stagediving fährt die Kamera von selbst mit.

**Mixed Reality (Meta Quest 3):** Im Browser der Quest erscheint im Startmenü „Im Raum spielen (Mixed Reality)“. Der Automat steht dann in Originalgröße in deinem Raum. Trigger oder Finger-Pinch: Flipper. Grip rechts oder A: Abschuss. B oder Grip links: Rütteln. Daumenstick drücken: Tisch vor dir neu platzieren. X: beenden. Geräte ohne Passthrough bekommen „In VR spielen“.

**Credits:** Jedes Gerät startet mit 20 Credits, ein Spiel kostet einen. Danach erscheint der Hinweis auf MultiMate.app. Die Credits liegen nur im Browser-Speicher (`localStorage`).

## Steuerung

| Aktion | Handy | Tastatur |
|---|---|---|
| Linker Flipper | linke Bildschirmhälfte | Pfeil links, A, linke Umschalttaste |
| Rechter Flipper | rechte Bildschirmhälfte | Pfeil rechts, D, rechte Umschalttaste |
| Abschuss | rechts halten, loslassen | Leertaste halten, loslassen |
| Rütteln | Knopf unten in der Mitte (quer: rechts oben) | Pfeil hoch, N |
| Kameraansicht | Knopf oben rechts | V |
| Pause | Knopf oben links | P, Esc |

## Selbst bauen

Voraussetzungen: Node.js 20+, Python 3.11+ mit Blender als Modul.

```bash
npm install
```

```bash
pip install bpy shapely fonttools brotli numpy pillow scikit-image embreex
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
| `node tools/physics-test.mjs --map` | Kugelphysik in Messwerten: Rollen, Abprall, Zielkurve der Flipper, Fangen, nichts verlässt den Tisch |
| `TABLE=riff node tools/shots.mjs` | Welcher Schuss ist von welchem Flipper mit wie viel Millisekunden Timing machbar |
| `node tools/tilt-test.mjs` | Ein Tilt beendet die Kugel in jeder Lage: Multiball, Solo, Flug, Tunnel, Mutterschiff |
| `node tools/e2e.mjs alien` | Browser-Test mit echter Grafik, Eingaben und Bot |
| `node tools/xr-test.mjs alien` | Mixed Reality mit emulierter Meta Quest 3 (IWER): Sitzung, Controller, Beenden |
| `node tools/shot.mjs build/shots alien-play` | Screenshot einer Szene |
| `node tools/views.mjs alien build/views` | Alle Kameraansichten auf Handy hoch, Handy quer und Desktop |
| `node tools/audio-test.mjs` | Pegel und Fehlerfreiheit aller Klänge |
| `node tools/art-preview.mjs alien build/art --debug` | Spielfeldgrafik als Bild, mit Geometrie-Overlay |

## Aufbau

| Pfad | Inhalt |
|---|---|
| `src/layout*.js` | Tischgeometrie in Millimetern, gemeinsame Quelle für Physik, Blender und Grafik |
| `src/physics.js` | Kugelphysik (1200 Hz) mit Drall, Reibung und Materialien, Flipper mit Masse, Rampen als Schienen, Strömung, Portale, bewegliche Körper |
| `src/game*.js` | Regeln: gemeinsame Basis plus eine Datei pro Tisch |
| `src/finds.js` | Versteckte Entdeckungen |
| `src/render.js` | three.js-Darstellung, Kameras, Partikel, Lampen |
| `src/render-riff.js`, `src/render-rotor.js`, `src/render-alien.js` | Was es nur auf einem Tisch gibt: Solo und Roxy, Fluss und Flug, Invasion |
| `src/render-look.js`, `src/render-extras.js` | Umgebung je Tisch, Lackspiegelung, Spiegelkugel, bedruckte Plastiks; Lichtkegel, Publikum, Lagerfeuer, Hologramm |
| `src/playfieldArt.js`, `src/art/` | Spielfeldgrafik, zur Laufzeit gemalt |
| `src/audio.js`, `src/jukebox.js` | Effekte und Musik per WebAudio, Jukebox für eigene Songs |
| `src/dmd.js`, `src/i18n.js` | Punktmatrix-Anzeige, Texte Deutsch und Englisch |
| `src/styles/tokens.css` | Design-Tokens: Farben, Schriften, Abstände je Tisch |
| `blender/` | Modellbibliotheken (Roxy: `assets_singer.py`), Tisch-Zusammenbau mit eingebackener Schattierung, Textur-Bake, Vorschauen |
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

Every table is a game of its own, not just another costume:

| | Riffgewitter: the concert | Rotorsturm: the rescue flight | Erdabwehr: the defence |
|---|---|---|---|
| Theme | hard rock, lightning and fire | Vietnam 1968, rescue pilots | aliens attack Earth |
| Idea | play on the beat: in the guitar solo, notes run towards the flippers | fly yourself: ball on the hook, pick up soldiers, dodge flak, watch the fuel | defend: five attack waves physically march down the playfield |
| Playfield | classic and dense: slingshots, three drums, ramp, orbits, turntable | four flippers instead of slingshots, a river with current and boats, two ramps, M16 diverter, Cu Chi tunnel under glass | open battlefield without ramps or orbits: portals in the walls, a tank cannon you aim, force-field domes |
| Ball rescue | stage diving: the fans carry the ball back on their hands | the helicopter winches it out of the outlane | three energy shields that have to survive hits and attackers |
| Characters | Roxy the singer on her show stage, chrome skull | helicopter, village, sunken steel helmet | war robot, mothership |
| Finale | encore multiball after five songs | evacuation multiball | mothership in low gravity, then the counterstrike |

**Discoveries:** every table hides six secrets. The start menu only gives hints; each find scores 25,000 points and stays in the collection on the device (`localStorage`).

**Ball physics:** the ball is a solid steel sphere with spin, not a puck. It skids before it rolls, loses more speed on rubber the harder it hits, and hops after hard impacts. The flippers have mass: raise one 26 to 40 ms before impact and the ball is caught dead. An engraving on every ball makes the spin visible.

All text is available in German and English. Camera views (player, full table, low angle, close up, top down) are switched with the button top right or the V key. During the solo, the flight, the tunnel and a stage dive the camera follows by itself.

**Mixed reality (Meta Quest 3):** in the Quest browser the start menu offers "Play in your room (mixed reality)". The cabinet then stands at full size in your room. Trigger or finger pinch: flippers. Right grip or A: launch. B or left grip: nudge. Click the thumbstick: place the table in front of you again. X: leave. Headsets without passthrough get "Play in VR".

**Credits:** every device starts with 20 credits and a game costs one. After that the game points to MultiMate.app. Credits are kept only in browser storage (`localStorage`).

## Controls

| Action | Phone | Keyboard |
|---|---|---|
| Left flipper | left half of the screen | left arrow, A, left Shift |
| Right flipper | right half of the screen | right arrow, D, right Shift |
| Launch | hold right, release | hold Space, release |
| Nudge | button at the bottom centre (landscape: top right) | up arrow, N |
| Camera view | button top right | V |
| Pause | button top left | P, Esc |

## Build it yourself

Requirements: Node.js 20+, Python 3.11+ with Blender as a module. Run the commands from the German section in the same order: install, export the layout, bake the playfield texture, build the table in Blender and bake its contact shadows (for each table `riff`, `rotor`, `alien`), then `npm run build` to bundle everything into `dist/`. `npm run serve` serves it locally.

**Music:** the six background songs (made with AI) are in `assets/music/`; `npm run build` adds them to the jukebox (key T skips to the next song). Further `.mp3` files there are picked up automatically. The single-file version leaves them out and plays the built-in synthesised soundtrack.

**Publish:** upload the `dist/` folder to any web host, for example Netlify.

## Tests

See the table in the German section: bot simulation, stuck-ball finder, physics measurements, shot map (which shot is makeable from which flipper), browser end-to-end test, screenshots, contact sheet of all camera views, audio check and playfield art preview.

## Structure

See the table in the German section. In short: `src/` is the game (layouts, physics, rules, renderer, art, audio, texts, design tokens), `blender/` builds the 3D tables, `assets/` holds the built tables and textures, `tools/` holds build, server and tests.

Fonts: Metal Mania, Black Ops One, Orbitron, Barlow, Barlow Condensed (SIL Open Font License).

Legal notice: [echomotion.ai/impressum](https://echomotion.ai/impressum) · © 2026 Echomotion GmbH
