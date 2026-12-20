# map-war · Kartenkrieg

<img src="public/icon.svg" alt="Kartenkrieg" width="96" align="right">

Eroberungsstrategie auf jeder Karte: Lade irgendeine Karte hoch, sie wird zum Schlachtfeld.
Gebiete, Grenzen, Seewege und Regionen werden automatisch erkannt, in der Werkstatt korrigiert
und dann mit 3D-Würfeln gegen Computer-Gegner erobert.

**Spielen:** https://heartcoders.github.io/map-war/

![Kartenkrieg im Design „Krone“](public/screenshot.png)

## Funktionen

- **Kronenfeldzug** (Prototyp): Roguelite mit 20 kurzen Gefechten auf immer neuen Karten, Beförderungen und Shop zwischen den Gefechten, siehe [Konzept](docs/kronenfeldzug.md)
- Gebietserkennung aus beliebigen Kartenbildern (Farbflächen, Grenzlinien, Wasser)
- Werkstatt: Pinsel, Teilen, Vereinen, Seewege setzen, Regionen und Boni
- Partie für 2–6 Spieler, Menschen und Computer gemischt, Kartentausch, Rückblick
- Echte 3D-Würfel mit Physik (oder kompakte Würfel)
- Zwei Designs: **Holo** (Neon-Hologramm) und **Krone** (Wachssiegel, Banner, Wappenschilde)
- Spielstand bleibt im Browser gespeichert; Karten lassen sich als Datei speichern und öffnen
- Mitgelieferte Karte „Mittelerde“

## Entwicklung

Voraussetzung: [Bun](https://bun.sh) ab 1.2

```bash
bun install
bun run dev        # Entwicklungsserver mit Hot Reload auf http://localhost:3000
bun test           # Tests für Erkennung, Regeln, Computer-Gegner und Kronenfeldzug
bun run typecheck  # TypeScript prüfen
bun run build      # Produktionsbuild nach dist/
bun run preview    # dist/ unter /map-war/ ausliefern, wie auf GitHub Pages
bun run icons      # App-Icons und Vorschaubild neu erzeugen
```

Jeder Push auf `main` baut die Seite und veröffentlicht sie über GitHub Actions auf GitHub Pages.

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `src/core` | Gebietserkennung, Kartenanalyse, Werkstatt-Operationen, Kartendatei |
| `src/game` | Spielregeln und Computer-Gegner |
| `src/run` | Kronenfeldzug: Run-Ablauf, Gefechtsregeln, Kartengenerator, Inhalte |
| `src/render` | Kartenzeichnung auf Canvas, Kamera, Eingabe |
| `src/dice` | Würfelanzeige; 3D-Würfel werden bei Bedarf nachgeladen |
| `src/ui` | Oberfläche als Lit-Komponenten |
| `docs` | Konzepte, z. B. [Kronenfeldzug](docs/kronenfeldzug.md) |
| `public` | Icons, Manifest und mitgelieferte Karten |
| `scripts` | Build, Entwicklungsserver, Vorschau, Icon-Erzeugung |

## Tech-Stack

Bun · TypeScript · Lit · three.js · cannon-es
