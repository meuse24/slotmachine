# Installation und Offline-Spiel

Die Startseite bietet **Install app**. Chromium verwendet nach Verfügbarkeit den
nativen Installationsdialog. iPhone/iPad erhalten eine Safari-Anleitung,
Android und Desktop eine passende Browser-Anleitung. In der installierten App
und nach erfolgreicher Installation verschwindet der Button.

Nach zwei beendeten Spielsitzungen erscheint auf der Startseite ein kleiner
Installationshinweis, wenn ein nativer Prompt oder die iOS-Anleitung verfügbar
ist. Er blockiert keine Eingabe und erscheint höchstens einmal pro Besuch.
**Not now** pausiert ihn 14 Tage; die zweite Ablehnung beendet den Hinweis
dauerhaft. Der Installationsbutton bleibt nutzbar. Einstellungen liegen unter
`localStorage['lucky7.install-nudge']`. Speicherfehler blockieren das Spiel nicht.

## Lokal starten

```powershell
npm start
```

Dann `http://127.0.0.1:8876/` öffnen. Mit `SLOT_PORT` lässt sich der Port ändern.
Auf einem öffentlichen Server ist HTTPS erforderlich. Direktes Öffnen von
`index.html` bleibt möglich; Installation und Service Worker sind dort deaktiviert.

## Bereitstellen und aktualisieren

Folgende Dateien gemeinsam im selben Web-Verzeichnis bereitstellen:

- `index.html`, `pwa.js`, `manifest.webmanifest`, `service-worker.js`
- `assets/logoFace.png`
- `assets/background-bronx.webp`, `assets/reload.wav`, `assets/m24-mic-drop.wav`
- `assets/icon-180.png`, `assets/icon-192.png`, `assets/icon-512.png`
- optional `assets/lucky-seven-song.mp3`, `assets/lucky-seven-theme.mp3`

Weitere WAV-Originale, XCF, `assets/source/`, Tests und `output/` werden für die Website nicht benötigt.
Relative URLs unterstützen auch Unterverzeichnisse.

`config/assets.json` ist die gemeinsame Dateiliste für Build, Deployment und Cache.
Der generierte Service Worker lädt Spiel, Hintergrund, Silhouette, Reload-Effekt, Sprachtag, Installationscode und Icons vollständig
in einen versionierten Offline-Cache. Beide MP3s werden optional gespeichert;
fehlende Songs verhindern keine Installation. Audio-Bytebereiche funktionieren
auch offline. `/` und `index.html` öffnen dieselbe gecachte Startseite.

Für jede Veröffentlichung die Cacheversion in `config/release.json` erhöhen, etwa von
`lucky-seven-v6` auf `lucky-seven-v7`. Zuerst HTML, Code, Bilder und Musik
bereitstellen, zuletzt den Worker. Worker und HTML mit Revalidierung ausliefern
(z. B. `Cache-Control: no-cache`). Den Worker-Dateinamen beibehalten.

Ein Update wartet auf vollständige Downloads. Die Startseite bietet **Update now**
und **Later**; es gibt kein automatisches Neuladen während des Spiels. Nur der
zustimmende Tab lädt nach Aktivierung neu. Andere geöffnete Tabs bieten später
freiwilliges Neuladen an. Ein fehlgeschlagener erforderlicher Download lässt die
bisherige Offline-Version aktiv. Bei Aktivierungsproblemen wird der Startbutton
nach zwölf Sekunden wieder freigegeben.

## Prüfung und Icons

```powershell
node tests/pwa.cjs
node scripts/generate-pwa-icons.cjs
```

Die Browserwerkzeuge verwenden Playwright aus diesem Projekt oder dem benachbarten
`dino`-Projekt. Für die Icon-Erzeugung kann `PLAYWRIGHT_PATH` alternativ auf das
Playwright-Modul zeigen. Die Icons zeigen ein dunkles Goldemblem mit Sieben,
Krone und M24-Silhouette; sie verwenden die eingebettete Spielschrift.

Die Tests verwenden einen isolierten lokalen Server in einem Unterverzeichnis:
nativer Prompt mit simuliertem Browserereignis, Ablehnung/Installation,
Hinweis und Pause, Desktop/Handy-Layouts, iOS-Anleitung, App-Modus, echter
Offline-Cache mit MP3-Bytebereichen, fehlende optionale Songs, echte wartende
Worker-Updates, mehrere Tabs und fehlgeschlagene Pflicht-Downloads.
Eine Installation auf einem Betriebssystem wird dabei nicht ausgeführt.
