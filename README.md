# Aufmaß Innentüren

App für das Aufmaß von Innentüren: Wandöffnung messen, Tür und Zarge auswählen, Großhandel anfragen, Angebot rechnen, Auftragsbestätigung mit dem Aufmaß abgleichen.

- `logik.js`: Türmaße, Verstellbereiche der Hersteller, Preise, Abgleich
- `geraet.js`: Bluetooth-Entfernungsmesser (Bosch GLM, Leica DISTO), läuft in Chrome auf Android. Unbekannte Geräte werden angezeigt mit dem, was sie senden
- `austausch.js`: Projekte per Datei zwischen Handy und PC übertragen
- `ab.js`: Auftragsbestätigung (PDF) auslesen und zuordnen, PDF-Leser in `pdf/` ist [pdf.js](https://github.com/mozilla/pdf.js) 4.10.38 (Apache 2.0)
- `app.js`, `stil.css`, `index.html`: Oberfläche
- `sw.js`: App ohne Netz

Projekte werden nur auf dem jeweiligen Gerät gespeichert, nicht in diesem Repository.

Vor jeder Veröffentlichung `VERSION` in `app.js` und `sw.js` um eins erhöhen, sonst bekommen offene Geräte die neue Fassung nicht sofort.

Tests: `node test/logik.test.js && node test/austausch.test.js && node test/ab.test.js && node test/geraet.test.js`
