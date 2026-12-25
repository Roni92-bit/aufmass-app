# Aufmaß Innentüren

App für das Aufmaß von Innentüren: Wandöffnung messen, Tür und Zarge auswählen, Großhandel anfragen, Angebot rechnen, Auftragsbestätigung mit dem Aufmaß abgleichen.

- `logik.js`: Türmaße, Verstellbereiche der Hersteller, Preise, Abgleich
- `geraet.js`: Bluetooth-Entfernungsmesser (Bosch GLM, Leica DISTO), läuft in Chrome auf Android
- `austausch.js`: Projekte per Datei zwischen Handy und PC übertragen
- `app.js`, `stil.css`, `index.html`: Oberfläche
- `sw.js`: App ohne Netz

Projekte werden nur auf dem jeweiligen Gerät gespeichert, nicht in diesem Repository.

Tests: `node test/logik.test.js && node test/austausch.test.js`
