# Eingebettete Daten

Diese Dateien enthalten große Datenblöcke getrennt vom handgeschriebenen Code.
Der Assembler bettet sie in die erzeugte HTML ein; sie werden nicht separat
heruntergeladen oder veröffentlicht.

- `artwork.json`: transparente WebP-Symbole als Data-URLs. Quellen und Hashes
  stehen in `assets/user-artwork/manifest.json`. Neu erzeugen mit
  `node scripts/prepare-user-artwork.cjs` (optional `--only SYMBOL`).
- `logo-pulses.json`: Vokal- und Instrumental-Basskurven. Nach Änderungen an den
  MP3s oder `config/audio.json` mit `node scripts/bake-logo-pulse.mjs` neu erzeugen.
  Dafür wird ffmpeg benötigt. Generator und Laufzeit teilen dieselbe Abtastrate.
- `fonts.css`: unveränderte lokale Bungee-/Orbitron-Fonts als Data-URLs, unter
  SIL Open Font License. Dieser Datenblock wurde aus der bisherigen HTML übernommen.

Die Generatoren erzeugen anschließend auch die lokale HTML neu. Historische
Graffiti-Ziffern im Archiv gehören nicht mehr zu den Laufzeitdaten.
