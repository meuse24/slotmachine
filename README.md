# Lucky Seven

[![Project checks](https://github.com/meuse24/slotmachine/actions/workflows/ci.yml/badge.svg)](https://github.com/meuse24/slotmachine/actions/workflows/ci.yml)

Ein Browser-Slotspiel im Hip-Hop- und Graffiti-Stil: fünf Canvas-Walzen,
ein mechanisch animierter Hebel und ein eigener Rap-Soundtrack.
Alle Credits und Gewinne sind Spielgeld.

**[Jetzt spielen](https://meuse24.info/apps/slotmachine/)** ·
[Installation als App](PWA.md) · [Release und Deployment](RELEASE.md)

![Lucky Seven mit fünf Walzen, Spielkonsole und Hebel](docs/images/gameplay.png)

## Funktionen

- Fünf Walzen mit eigenen Symbolen, Gewinnlinien, Wilds und Freispielen.
- STREET TAG, CHAIN REACTION, MIC DROP und BLOCK PARTY inszenieren Spins und Gewinne.
- Vokal- und Instrumental-Soundtrack, getrennte FX-Steuerung und musiksynchrone Animationen.
- Responsive Darstellung für Desktop und Smartphone; Maus-, Touch- und Tastaturbedienung.
- Installierbare PWA mit Offline-Spiel und Offline-Musik nach erfolgreichem Caching.
- Unterstützung für reduzierte Bewegung und automatisierte Spiel-, PWA- und Release-Tests.

## Lokal starten

Voraussetzung: Node.js ab Version 22 mit npm.

```powershell
git clone https://github.com/meuse24/slotmachine.git
cd slotmachine
npm ci
npm start
```

`npm start` erzeugt die HTML aus den Quellen und startet den lokalen Server auf
`http://127.0.0.1:8876/`. Nach Quelländerungen `npm run assemble` ausführen und neu
laden. `npm run build` erzeugt zusätzlich die minimierte Auslieferung in `release/`.
Die erzeugte `index.html` funktioniert auch direkt per `file://` zusammen mit dem
vorhandenen `assets/`-Verzeichnis. JavaScript, CSS, Fonts und Walzensymbole bleiben
eingebettet; zur Laufzeit gibt es keine Modulimporte oder Quellcode-Downloads.

## Projektstruktur

`index.html` und `service-worker.js` sind erzeugte Dateien und bleiben für die
direkte Nutzung im Repository enthalten. `release/` wird mit `npm run build`
lokal erzeugt und von Git ignoriert. Das interne Arbeitsprotokoll `progress.md`
bleibt ebenfalls lokal. Änderungen gehören in die folgenden Quellen:

| Ort | Zuständigkeit |
| --- | --- |
| `src/index.template.html` | HTML-Struktur und Start-/Spiel-/Endscreen |
| `src/styles/` | Basis, Gehäuse, Konsole, Screens, Hebel und Dialoge |
| `src/game/rules.js` | Symbole, virtuelle Walzen, Gewinnlinien und Auswertung |
| `src/game/timing.js` | Benannte Übergangstimer und gemeinsame Zeitkonstanten |
| `src/game/audio.js` | Synthese, Musikauswahl, FX-Mute und Lautstärkeabsenkung |
| `src/game/branding.js` | Ghettoblaster und medienzeitabhängige Bassanimation |
| `src/game/reels.js` | Symbolaufbereitung, Walzenphysik und Trefferzeichnung |
| `src/game/coins.js` | Auszahlungsmünzen und Münzhaufen |
| `src/game/presentation.js` | STREET TAG, CHAIN REACTION, MIC DROP, BLOCK PARTY, WinFX |
| `src/game/round.js` | Guthaben, Bonusstatus, Rundenübergänge und Gewinnanzeigen |
| `src/game/controls.js` | Hebel, Buttons, Tastatur und Soundbedienung |
| `src/game/app.js` | Zeichenzyklus, Layout, Start, Auszahlung und Neustart |
| `src/generated/` | Eingebettete Bilddaten, Fonts und vorberechnete Basskurven |
| `config/assets.json` | Gemeinsame Cache-, Build- und Veröffentlichungsdateien |
| `config/audio.json` | Abtastung und Glättung der Basskurven |
| `config/release.json` | Buildkennung und Worker-Cacheversion |

Die Reihenfolge in `scripts/project-config.mjs` ist die Initialisierungsreihenfolge
der klassischen Scripts. Sie bleibt explizit, damit die gebaute HTML ohne
Modullader funktioniert. `npm run check:generated` erkennt veraltete Ausgabedateien;
Build und Deployment prüfen außerdem die Hashes der Entwicklungsquellen.

## Zustands- und Zeitregeln

- `game.credits` ist das tatsächliche Guthaben. Ein Gewinn wird in `presentWin()`
  genau einmal gebucht. `game.roll` zählt ihn nur optisch hoch; Überspringen oder
  Exit dürfen deshalb keine zweite Gutschrift auslösen.
- `game.bonus` hält `remaining`, `active`, `pending` und `totalWin`. Beim letzten
  Freispiel ist `remaining` bereits null, während `active` bis zum Rundenabschluss
  wahr bleibt. `pending` wird erst beim anschließenden Bonusübergang verbraucht.
- `roundState()` leitet die Spielphase aus diesen Zuständen ab. Die sichtbare
  Bonusinszenierung (`BlockParty.phase`) ist davon getrennt und verändert keine
  Gewinnregeln. Der externe Textzustand liefert weiterhin Guthaben und Effekte.
- `RoundFlow` besitzt die verzögerten Runden-/Screenübergänge. Eine neue Runde
  oder Exit verwirft die alten Timer samt bereits eingereihten Callbacks.
  Ressourcendisconnects von Web Audio und die Hebelfeder haben eigene Lebenszeiten.
- `now()` und Medien-/Animationszeiten verwenden Sekunden; Timerargumente und
  `*Ms`-Konstanten verwenden Millisekunden.
- Musikauswahl und FX-Mute sind unabhängig. Gameplay-Ducking und der kurze
  Reload-Effekt verwenden getrennte Lautstärkefaktoren, damit das Ende eines
  Effekts nicht die Absenkung eines anderen aufhebt.
- Produktionsstopps verwenden `crypto.getRandomValues()`. Effekt-Zufall und die
  deterministischen Test-Fixtures dürfen diese Auswahl nicht beeinflussen.

## Prüfen

Nach der ersten Installation die Testbrowser installieren:

```powershell
npx playwright install chromium
```

Unter Linux installiert `npx playwright install --with-deps chromium` zusätzlich
die benötigten Systembibliotheken.

```powershell
npm test                    # Build, Kernlogik, Spiel, PWA, Release-Vergleich
npm run test:unit           # Schnelle Regeln-/Timer-/Assetverträge
npm run test:game           # Echte Spins, Gewinne, Audio, Effekte und Layouts
npm run test:pwa            # Installation, Updates und Offline-Betrieb
npm run test:release        # Neubau und Source-/Release-Vergleich
```

Die Spieltests verwenden Chromium und simulierte Viewports; Plattformprüfungen
können separat Firefox/WebKit oder ein angeschlossenes Android-Gerät verwenden.
`tests/helpers/game.cjs` liefert portable URLs und gemeinsame deterministische
Walzen-Fixtures. Die Tests drehen echte Walzen und buchen keine erfundenen Gewinne.
Der alte Aufruf `node tests/ghetto-sound.cjs` verweist auf die aktuelle gemeinsame
Soundprüfung. Live- und Gerätetests bleiben explizite Aufrufe und gehören nicht
zum automatischen lokalen Gesamtcheck.

GitHub Actions führt bei Pushes auf `main` und bei Pull Requests die Prüfung
der generierten Dateien sowie Build und vollständige Tests aus. Der Workflow
benötigt keine privaten Originalmedien oder Deployment-Zugangsdaten.

Veröffentlichung und Nachweise: [RELEASE.md](RELEASE.md).
Installations- und Updateverhalten: [PWA.md](PWA.md).

Originalmedien und alte Entwürfe unter `assets/source/` bleiben privat und werden
von Git ignoriert. Öffentliche Checkouts enthalten die vorbereiteten Medien und
eingebetteten Daten für Start, Build und Tests. Nur die optionale erneute
Aufbereitung von Bildern benötigt die lokalen Originale; Details stehen in
[assets/README.md](assets/README.md).

## Kommentare und Dokumentation

Codekommentare und API-Beschreibungen werden auf Englisch verfasst, passend zu
Bezeichnern und Entwicklungswerkzeugen. Die Projektdokumentation bleibt auf
Deutsch. Sichtbare Spieltexte sind davon unabhängig.

Kommentare erklären Gründe, Zustandsverträge, Maßeinheiten und nicht offensichtliche
Berechnungen. Offensichtliche Anweisungen benötigen keine Nacherzählung. JSDoc
steht an Schnittstellen, deren Datenform oder Lebenszyklus sonst schwer erkennbar
wäre; interne Hilfsfunktionen benötigen keine vollständige Parameterliste.

Bei Verhaltensänderungen zugehörige Kommentare und Tests mitpflegen. Architektur
und gemeinsame Regeln stehen hier, Veröffentlichungsdetails in `RELEASE.md` und
Installationsverhalten in `PWA.md`. Generierte Quellen nicht von Hand kommentieren;
sie übernehmen Kommentare aus `src/` beim Assemblieren.

## Mitmachen

Fehler und Verbesserungsvorschläge können über die
[GitHub Issues](https://github.com/meuse24/slotmachine/issues) gemeldet werden.
Für Fehler bitte Browser, Gerät beziehungsweise Fenstergröße, Schritte zur
Reproduktion und das erwartete Verhalten angeben.

Änderungen an den Quellen vornehmen und vor einem Pull Request
`npm run assemble` sowie `npm test` ausführen. Hinweise zu Kommentaren
und generierten Dateien stehen oben. Bitte die getrennten Lizenzbedingungen
für Code und Medien beachten.

## Lizenz

Der eigene Programmcode und die Projektdokumentation stehen unter der
[MIT-Lizenz](LICENSE). Copyright: 2026 meuse24.

Medien (Bilder, Logos, Musik und Sounddateien), Schriftarten und eingebettete
Kopien dieser Inhalte sind von dieser MIT-Freigabe ausgenommen. Das gilt auch
für die Mediendaten unter `src/generated/` sowie in erzeugten HTML-Dateien.
Die eigenen Medien dürfen gemäß [Medienlizenz](MEDIA-LICENSE.md) mit dem Spiel
und bearbeiteten Versionen des Spiels genutzt und weitergegeben werden, auch
kommerziell. Eine eigenständige Nutzung in anderen Projekten ist damit nicht
freigegeben. Vorhandene Drittanbieter-Lizenzen gelten weiterhin.

## Entstehung

Das Projekt wurde mit Unterstützung von Codex und Claude Code programmiert.
Bilder wurden mit ChatGPT und Gemini erzeugt. Die Musik wurde mit Suno erstellt;
nach Angabe des Projektinhabers besteht ein Abonnement mit Nutzungsrechten an
den Songs. Weitere Angaben zur Medienherkunft stehen in
[assets/README.md](assets/README.md).
