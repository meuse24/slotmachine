# Medien

- `background-bronx.webp`: optimierter Hintergrund aller drei Screens.
- `logoFace.png`: Original-Silhouette im Spiel und auf den Menü-Screens.
- `lucky-seven-song.mp3`, `lucky-seven-theme.mp3`: Vokal und Instrumental.
- `reload.wav`: kurzer Effekt bei LOAD CREDITS, volle Lautstärke bei aktivierten FX.
- `m24-mic-drop.wav`: eigener synthetischer Sprachtag „M twenty four. Run this block!“, offline mit Microsoft David Desktop erzeugt. Reproduzierbar über `scripts/generate-mic-tag.ps1`; keine Künstleraufnahme.
- `icon-*.png`: App-Icons.
- `user-artwork/`: optimierte Symbole und ihre Quellinformationen.
- `source/` (nur lokal, nicht in Git): unveränderte PNG/JPG-, WAV- und XCF-Originale; die bisherigen Bilder liegen in `source/bilder/`.
- `source/archive/digits/`, `source/archive/rap-symbols/` (nur lokal): frühere Symbol-/Ziffernvarianten; nicht im aktiven Spiel verwendet. `scripts/prepare-digits.cjs` erzeugt die historischen Ziffern im lokalen Archiv.

Build und Deployment übernehmen ausschließlich benötigte Laufzeitdateien.
Die gemeinsame Dateiliste steht in `config/assets.json`; eingebettete Symbole,
Schriftarten und Basskurven liegen als Quelldaten in `src/generated/`.
Originale und Archivdateien bleiben lokal unter `assets/source/` und werden
weder in Git versioniert noch beim Website-Deployment übertragen. Das öffentliche
Repository enthält die vorbereiteten Spielmedien. Die Schriftarten bleiben
direkt in der HTML eingebettet.

Start, Build und Spieltests benötigen keine privaten Originale. Der Artwork-Test
prüft zusätzlich deren Quellhashes, wenn sie lokal vorhanden sind. Die erneute
Aufbereitung mit `prepare-user-artwork.cjs`, `prepare-background.cjs` und
`prepare-digits.cjs` benötigt die jeweiligen lokalen Originale; ein öffentlicher
Checkout verwendet die bereits vorbereiteten Dateien.

## Herkunft und Freigabe

Angaben des Projektinhabers zur Entstehung:

- Musik: mit Suno erzeugt; Abonnement mit Nutzungsrechten an den Songs vorhanden.
  Dies betrifft die Vokal- und Instrumentalversion sowie ihre WAV-Originale.
- Bilder: mit ChatGPT und Gemini erzeugt. Eine Zuordnung jedes einzelnen Bildes
  zum jeweiligen Dienst ist bislang nicht dokumentiert.
- Der M24-Sprachtag wurde laut vorhandenem Generatorskript mit Microsoft David
  Desktop erzeugt, siehe oben.

Medien und eingebettete Kopien sind von der MIT-Lizenz des Programmcodes
ausgenommen. Für die eigenen Medien gilt die
[Medienlizenz](../MEDIA-LICENSE.md): Verwendung, Bearbeitung und Weitergabe sind
zusammen mit Lucky Seven und bearbeiteten Versionen dieses Spiels erlaubt,
auch kommerziell. Eigenständige Nutzung in anderen Projekten ist damit nicht
freigegeben. Die Medienlizenz und vorhandene Urheberhinweise sind beizubehalten.
Für Schriftarten und andere Drittanbieter-Inhalte gelten die jeweiligen Lizenzen.
Die SIL-OFL-Lizenz für Sedgwick Ave Display liegt unter `fonts/` bei; Bungee und
Orbitron sind in `src/generated/README.md` als SIL-OFL-Schriftarten dokumentiert.

Suno beschreibt die Rechte für während eines Pro-/Premier-Abonnements erzeugte
Songs in seiner [offiziellen Erläuterung](https://help.suno.com/en/articles/2416769).
Abonnement- und Erstellungsnachweise sollten außerhalb des öffentlichen
Repositorys aufbewahrt werden.
