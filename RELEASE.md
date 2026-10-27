# Release und Deployment

Veröffentlicht: **2026-10-26.28**, Worker-Cache **lucky-seven-v44**.
Live: <https://meuse24.info/apps/slotmachine/>.

Start- und Game-Over-Screen verwenden dieselbe Branding-Anordnung: kleinerer
Ghettoblaster, etwas größerer Kopf und gleichmäßige Abstände anhand der sichtbaren
Bildkanten statt transparenter PNG-Ränder.

Mit `translate="no"` am HTML-Element und Google-`notranslate`-Meta-Tag;
beide Angaben sind auch in der minifizierten Live-Version geprüft.

Nach Leerung des Serververzeichnisses vollständig neu veröffentlicht,
inklusive simulierter Hebelsperre. Beide MP3s liegen ausschließlich unter `assets/`;
die entsprechenden Pfade im Hauptverzeichnis liefern HTTP 404.

## Bauen und prüfen

Die lesbaren Quellen liegen in `src/`, gemeinsame Einstellungen in `config/`.
`npm run assemble` erzeugt daraus `index.html` und `service-worker.js`.
`release/` wird lokal mit `npm run build` erzeugt, von Git ignoriert und enthält
die vollständige Auslieferung. Ein frischer Checkout enthält diesen Ordner noch
nicht. Terser minimiert JavaScript, CSSO das CSS ohne Umstrukturierung,
HTMLMinifier-Terser das Markup. Schriftarten bleiben in der HTML eingebettet.
Dateigrößen, Kompressionswerte und SHA-256-Hashes stehen in `release/size-report.json`.
Generierte Dateien nicht manuell bearbeiten.

```powershell
npm ci
npm test
npm run check:generated
$env:SLOT_RELEASE_DIR = 'release'
npm run test:pwa
Remove-Item Env:SLOT_RELEASE_DIR
```

`test:release` vergleicht Start, Spiel, Gewinntabelle und Game Over in drei
Fensterformaten: Spielzustände, Geometrie und Screenshots. Das Zufallsergebnis
wird nur im Test festgelegt. `npm test` baut und prüft Kernlogik, Spiel, PWA und
Release. Die einzelnen Gruppen stehen als `test:unit`, `test:game`, `test:pwa` und
`test:release` bereit. Quellstruktur und Zustandsregeln: [README.md](README.md).

## Veröffentlichen

`ftp.txt` enthält die HTTPS-Spieladresse sowie Server, Username und Passwort.
Die Datei bleibt lokal und ist von Git und Deployment ausgeschlossen.

Für ein neues lokales Setup `ftp.example.txt` nach `ftp.txt` kopieren und die
Platzhalter ersetzen. Echte Zugangsdaten gehören ausschließlich in die ignorierte
`ftp.txt`. Die Vorlage wird nicht mit der Website ausgeliefert.

```powershell
npm run deploy -- --dry-run
npm run deploy
node tests/live-release.cjs
```

Der Upload nutzt FTPS mit TLS 1.2; das Passwort geht ausschließlich über stdin
an curl. Vor dem Upload werden öffentliche Dateien unter `output/deploy-…/before/`
gesichert. `config/assets.json` definiert die dreizehn Dateien: Hintergrund, Reload-WAV, M24-Sprachtag,
drei Icons, Silhouette, zwei MP3s, Manifest, PWA-Code, HTML und Service Worker.
Medien und Code werden zuerst übertragen, HTML danach und der Worker zuletzt.
Originalmedien, Archive, Tests und Zugangsdaten werden nicht veröffentlicht.
Alte Serverdateien werden nicht gelöscht.

Alle dreizehn Dateien werden anschließend per HTTPS/SHA-256 verifiziert.
`output/last-deployment.json` enthält den Nachweis ohne Zugangsdaten.
Vor einer geänderten Veröffentlichung Build und Cache in `config/release.json`
erhöhen, dann neu bauen. Veraltete Builds, nicht assemblierte Quellen und die Wiederverwendung des aktiven
Live-Caches werden abgewiesen. Weitere Installationsdetails: [PWA.md](PWA.md).

Die Live-Prüfung vom 26.10.2026 bestätigte Build .28 und Cache v44,
alle 13 Dateihashes, Manifest, Installierbarkeit, Spiel, Musik, Reload-Effekt und
Offline-Modus ohne Browserfehler. Die zusätzliche Feature-Prüfung zu Build .24 bestätigte
bewegte Startsymbole, Boxenanimation für Vokal und Instrumental sowie STREET TAG.
Nachweise liegen unter `output/release/live/` und `output/last-deployment.json`.

## Verhalten und gezielte Prüfungen

Während laufender Spins lässt sich der Hebel nur sieben unskalierte
Kabinetts-Pixel bis zu einem festen Anschlag ziehen. Ein kurzes mechanisches
Klack ertönt einmal je Zugversuch und respektiert FX-Mute. Klick, Touch und
Enter/Leertaste verwenden dieselbe Sperre. Der ursprüngliche Startzug darf
normal zurückfedern; ein gesperrt begonnener Zug löst nach Spinende keine
verzögerte Runde aus. Der STOP-Button bleibt bedienbar.
`node tests/lever-lock.cjs` prüft Anschlag, Rückfederung, Eingabearten,
Stummschaltung, Credits und das Freigeben nach einem echten Spin.

Die Startscreen-Symbole schweben wieder leicht versetzt mit der ursprünglichen
1,6-s-Animation. Bei ausgeblendetem Startscreen pausiert sie; bei reduzierter
Bewegung bleiben die Symbole statisch.

Die Ghettoblaster-Boxen und Schallringe folgen auf Intro und Outro sowohl dem
Vokal als auch dem Instrumental. Beide MP3s besitzen eine eigene eingebettete
Basskurve, erzeugt mit `node scripts/bake-logo-pulse.mjs` (ffmpeg erforderlich).
Trackwechsel setzt die Animation zurück; OFF, Pause und reduzierte Bewegung
halten die Boxen an. `node tests/logo-tracks.cjs` prüft echte Medienwiedergabe,
beide Kurven, Trackwechsel, Loop-Ende, Pause und die Animation auf beiden Screens.

STREET TAG setzt bei jedem Spin für 650 ms einen wechselnden Rahmenstempel
(DROP THAT!, BRONX STYLE, M24 IN THE HOUSE) mit leisem Vinyl-Scratch. Turbo
zeigt für 220 ms nur einen Lichtstrich. CHAIN REACTION rahmt bei regulären
Gewinnen unter 15× Einsatz ausschließlich bezahlte Symbole mit goldenen
Kettengliedern ein. FRESH gilt unter 4×, DOPE ab 4×. Das Medaillon folgt der
Einzelgewinnanzeige; in niedrigem Querformat erscheint es im Nachrichtenfeld.
Beide Effekte respektieren reduzierte Bewegung und fügen keine Wartezeit hinzu.
`node tests/street-chain.cjs` prüft echte Spins und Gewinnfolgen in vier Größen;
`STREET_BROWSER=firefox` bzw. `webkit` prüft zusätzlich die 320px-Ansicht.

Große Gewinne ab 15× Gesamteinsatz beginnen mit MIC DROP, fallendem Mikrofon,
Goldimpuls und lokalem M24-Sprachtag; nach 1,35 s zählt BIG FLEX den Gewinn hoch.
Antippen der Walzen oder DROP IT überspringt den Zähler. FX-Mute stoppt den Tag.
BLOCK PARTY inszeniert die bestehenden Freispiele mit warmen Lichtern,
Lautsprecherringen, DROPS LEFT und SESSION CASH. Zusätzliche Freispiele heißen
ENCORE!, der Abschluss SESSION COMPLETE. Regeln, Multiplikator und Musikauswahl
bleiben erhalten. Reduzierte Bewegung zeigt die neuen Motive statisch.
`node tests/rap-features.cjs` prüft echte Gewinn-/Bonusfolgen in vier Layouts.

Die Soundbuttons wechseln zwischen **RAP VIBES SOUND OFF**, **VOC ON** und
**INST ON**. Neue Seitenaufrufe beginnen ohne Ton. Die erste Interaktion auf
dem Startscreen aktiviert den Vokalsong; Soundklick und Spielstart fordern
Vollbild an. LOAD CREDITS aktiviert Musik und spielt bei aktiven FX `reload.wav`
mit voller Medienlautstärke; die Musik wird dabei kurz abgesenkt.

Das größere M24-Emblem überlappt die Titelleiste. Bei zu wenig Guthaben stehen
ADD CREDITS und OFF als Overlay über den Walzen bereit. Freispiele laufen
weiter; Aufladen oder ein bezahlbarer kleinerer Einsatz entfernt das Overlay.

- `node tests/sound-start.cjs`, `node tests/game-sound.cjs`: Soundrotation, Start und Vollbild.
- `node tests/reload-sound.cjs`: Reload-Wiedergabe, FX-Mute und Musikabsenkung.
- `node tests/credit-overlay.cjs`: Emblem, Guthabenende, Aufladen und OFF in fünf Größen.
- `node tests/browser-compat.cjs`: Chrome, Edge, Firefox und WebKit.
- `node tests/phone-smoke.cjs`: ein per ADB autorisiertes Android-Handy; eigene Testseite, Touch, Rotation und Offline-Modus. Alternativ mit `SLOT_ANDROID_SERIAL` ein Gerät wählen.

## Lokale Artefakte

`release/` und das interne Arbeitsprotokoll `progress.md` bleiben lokal und sind
von Git ausgeschlossen. Vor Deployment sowie direkten Release-/Gerätetests mit
`npm run build` die Auslieferung erzeugen. `npm test` baut sie automatisch.

`output/` ist von Git und Deployment ausgeschlossen. Aktuelle Prüfnachweise
und das letzte Deployment-Backup bleiben erhalten. Ältere Screenshots,
experimentelle Hilfsskripte und frühere Backups können entfernt werden.
Originalmedien und historische Assetvarianten bleiben ausschließlich lokal unter
`assets/source/`; dieses Verzeichnis ist von Git ausgeschlossen.
