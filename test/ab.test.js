const X = require('../ab.js'), A = require('assert');
// Erfundene Auftragsbestätigungen, keine echten Unterlagen.
const seite = l => l.flatMap((t, i) => { const m = t.match(/^( *)(.*)/); return [{ str: m[2], width: m[2].length * 5, transform: [10, 0, 0, 10, 40 + m[1].length * 5, 800 - i * 14] }]; });
const s = (id, o = {}) => ({ id, raum: '', menge: 1, br: 860, ho: 1985, din: 'L', falz: 'G', band: '2', herst: 'PRÜM', ws: 145, modell: 'CPL weiß', ...o });
const kopf = ['Auftragsbestätigung 4711', '12345 Musterstadt', 'Pos Menge Bezeichnung Preis'];
const alles = ['menge', 'br', 'ho', 'din', 'falz', 'band', 'herst', 'ws', 'modell'];
const passt = (r, x) => { for (const k of alles) A.equal(r.ergebnis[x.id].ab[k], x[k], x.id + ' ' + k); };

// getrennte Positionen für Tür und Zarge
const getrennt = [...kopf,
  '10 1,00 Stück PRÜM Türblatt CPL weiß 145,00', '     860 x 1985 mm, gefälzt, DIN links, Band V 0020',
  '20 1,00 Stück PRÜM Zarge CPL weiß 118,00', '     860 x 1985 x 145 mm DIN links, Band V 3400 WF',
  '30 1,00 Stück PRÜM Türblatt CPL weiß 145,00', '     735 x 1985 mm, gefälzt, DIN rechts, Band V 0020',
  '40 1,00 Stück PRÜM Zarge CPL weiß 118,00', '     735 x 1985 x 100 mm DIN rechts, Band V 3400 WF',
  '50 1,00 Stück Frachtkosten 45,00', 'Gesamt netto 571,00'];
const a = s('a'), b = s('b', { br: 735, din: 'R', ws: 100 });
let r = X.auslesen([seite(getrennt)], [a, b]); passt(r, a); passt(r, b); A.equal(r.uebrig.length, 0); A.equal(r.sonst.length, 1);

// jede einzelne Abweichung muss auffallen
for (const [alt, neu, k, wert] of [['145 mm DIN links', '165 mm DIN links', 'ws', 165], ['145 mm DIN links', '145 mm DIN rechts', 'din', 'R'], ['gefälzt, DIN links', 'gefälzt, DIN rechts', 'din', 'R'], ['860 x 1985 mm', '860 x 2110 mm', 'ho', 2110], ['1985 mm, gefälzt, DIN links', '1985 mm, stumpf, DIN links', 'falz', 'S']]) {
  r = X.auslesen([seite(getrennt.map(t => t.replace(alt, neu)))], [a, b]); A.equal(r.ergebnis.a.ab[k], wert, alt); passt(r, b);
}
// fehlende Angabe bleibt offen
r = X.auslesen([seite(getrennt.map(t => t.replace('1985 x 145 mm DIN links', '1985 x 145 mm')))], [a, b]); A.equal(r.ergebnis.a.ab.din, undefined);
// falsche Menge, fehlende und zusätzliche Position
r = X.auslesen([seite(getrennt.map(t => t.replace('20 1,00', '20 2,00')))], [a, b]); A.equal(r.ergebnis.a.ab.menge, 2);
r = X.auslesen([seite(getrennt)], [a, b, s('c', { ho: 2110 })]); A.deepEqual(r.ergebnis.c.fehlt, ['Türblatt', 'Zarge']); A.deepEqual(r.ergebnis.c.ab, {});
r = X.auslesen([seite(getrennt)], [a]); A.equal(r.uebrig.length, 2);

// Sammelposition: Menge 2 deckt zwei gleiche Türen, Höhe zuerst, LI/RE-Kürzel
const sammel = [...kopf, '1 2 Stk Jeld-Wen Türblatt Weiß lackiert LI 1985x860 gefälzt V0026 WF', '2 2 Stk Jeld-Wen Zarge VZ-6 Weiß lackiert LI 1985x860x145 mm V4400 WF', 'Summe 500,00'];
const j = i => s(i, { herst: 'JELD-WEN', band: '3', modell: 'weiß lackiert' });
r = X.auslesen([seite(sammel)], [j('x'), j('y')]); passt(r, j('x')); passt(r, j('y')); A.equal(r.uebrig.length, 0);
r = X.auslesen([seite(sammel)], [j('x')]); A.equal(r.ergebnis.x.ab.menge, 2);
r = X.auslesen([seite(sammel)], [j('x'), j('y'), j('z')]); A.equal(Object.values(r.ergebnis).filter(e => e.fehlt.length).length, 1);

// Element in einer Position, Zentimeter
r = X.auslesen([seite([...kopf, 'Pos. 1 1 Stück Türelement Prüm CPL weiß 86,0 x 198,5 cm', '     gefälzt DIN L Wandstärke 145 Band V3400 WF'])], [a]); passt(r, a);
// Aufbau mit Seitenwechsel mitten in der Position, Zentimeter je Maß, Kopf und Fuß auf jeder Seite
const oben = ['Musterholz GmbH', 'Pos Artikelnr. Länge Breite Stärke'], unten = ['Ü b e r t r a g', 'Bank Muster'];
const blatt = l => seite([...oben, ...l, ...Array(20 - l.length).fill(' '), ...unten]);
const tuer = (n, br, d) => [`${n} 700000000000001 3`, `Stiltür Stiba Plus 2F, 1flg., 198,5 cm ${br} cm 39,0 mm`, 'gefälzt, Weiß lackiert WL10', 'Design: Modell StibaPlus 2F', 'Schloss: Schloss BB 20/235/55 mm', 'Band: Band Simons V 0026 WF', 'Din Richtung: ' + d];
const zarge = (n, br, w, d) => [`${n} 700000000000002 3`, `Holzzarge, BK060 rund , 198,5 cm ${br} cm ${w} mm`, 'gefälzt, Weiß lackiert WL10', 'Oberfläche: Weiß lackiert WL10', 'Band: Band Simons V 4400 WF', 'Zargenverstellbereich: ab WD 100mm -7/+15mm, WD 80mm', '-0/+20mm, WD 70mm -0/+10mm', 'Din Richtung: ' + d];
const T = tuer('0020', '86,0', 'L'), ZG = zarge('0030', '86,0', '145,0', 'L');
const lang = [blatt([...T, '2 2 ST', ...ZG.slice(0, 3)]), blatt([...ZG.slice(3), '2 2 ST', ...tuer('0040', '73,5', 'R')]), blatt(['1 1 ST', ...zarge('0050', '73,5', '205,0', 'R'), '1 1 ST', '0060 700000000000003 1', 'Drückergarnitur für Zimmertüren', '3 3 ST', 'Netto-Betrag 1,00'])];
const w = (i, o) => s(i, { herst: 'JELD-WEN', band: '3', modell: 'Stiba 2F', ...o }), drei = [w('a'), w('b'), w('c', { br: 735, din: 'R', ws: 205 })];
r = X.auslesen(lang, drei); A.deepEqual(r.eintraege.map(e => [e.nr, e.art, e.menge]), [[20, 'tuer', 2], [30, 'zarge', 2], [40, 'tuer', 1], [50, 'zarge', 1], [60, 'druecker', 3]]);
A.equal(r.uebrig.length, 0); A.equal(r.ergebnis.a.ab.modell, undefined); // Wortlaut weicht ab: Mensch entscheidet
r = X.auslesen(lang, drei, [], { 'stiba 2f': [r.ergebnis.a.modell] }); drei.forEach(x => passt(r, x));

// Aufbau 5,10,15 mit Höhe/Breite/Stärke, Paketzeilen, fremdem Wort "Verstellbereich" am Ende
const liefer = seite(['L I E F E R S C H E I N Seite: 1', 'Pos. Material Bezeichnung Abmessung', ' 5 50000001 ASTRA-Tür CPL Weiß 9016 1985/860/39 mm', '     Röhrenspan DIN rechts', '     BB-Schloss 55D, V0020 vern.', ' Paket: 1 1 St 39 mm 860 mm 1985 mm', '          2 St',
  '10 50000002 ASTRA smart²-Zarge-B60 1985/860/140 mm', '     CPL Weiß 9016 DIN rechts', '     V3400/50 WF vern.', ' Paket: 1 1 St 140 mm 860 mm 1985 mm', '          2 St', '15 50000003 Rundrosettengarnitur', '          2 St', ' ASTRA-Zarge: Verstellbereich der Wandstärke: - 5 / + 15 mm']);
const as = s('a', { herst: 'ASTRA', din: 'R', ws: 140, menge: 2, modell: 'CPL weiß' });
r = X.auslesen([liefer], [as]); passt(r, as); A.equal(r.uebrig.length, 0); A.equal(r.lieferschein, true); A.equal(r.eintraege[2].art, 'druecker');
A.equal(X.auslesen([seite(['Nur ein Brief'])], [a]).eintraege.length, 0);
A.deepEqual(X.masse('860x1985x40 mm').map(m => [m.br, m.ho, m.dritt]), [[860, 1985, 40]]);
A.equal(X.masse('Tel 0251/860 1985').length, 0);
console.log('ok');

// Schloss und Drücker
const pos = (n, l, m) => [`${n} 70000000000000${n.slice(1, 3)} 1`, ...l, `${m} ${m} ST`];
const mitDrk = (bb, wc, schloss = 'BB') => [blatt([...T.map(l => l.replace('Schloss BB', 'Schloss ' + schloss)), '2 2 ST']), blatt([...ZG, '2 2 ST']),
  blatt([...pos('0040', ['Muster - Drückergarnitur', 'Modell Eins, Edelstahl matt, WC-Garnitur,', 'runde Rosetten'], wc), ...pos('0050', ['Muster - Drückergarnitur', 'Modell Eins, Edelstahl matt, BB-Garnitur,', 'runde Rosetten'], bb)])];
const D = [{ k: 'BB|eins', art: 'BB', modell: 'Eins Edelstahl', menge: 2 }], zwei = [w('a', { schloss: 'BB' }), w('b', { schloss: 'BB' })];
r = X.auslesen(mitDrk(2, 1), zwei, [], {}, D);
A.equal(r.ergebnis.a.ab.schloss, 'BB'); A.deepEqual(r.druecker.ab['BB|eins'], { menge: 2, modell: 'Eins Edelstahl', text: 'Muster - Drückergarnitur Modell Eins, Edelstahl matt' });
A.equal(r.druecker.anzahl, 3); A.equal(r.druecker.uebrig.length, 1);
A.deepEqual(X.widersprueche(r.eintraege), ['2 Türen, aber 3 Drückergarnituren.', '1 Drückergarnitur für WC, aber keine Türen mit diesem Schloss.']);
// anderer Wortlaut: Menge ja, Modell erst nach Bestätigung, danach bekannt
const D2 = [{ ...D[0], modell: 'Zwei' }]; r = X.auslesen(mitDrk(2, 1), zwei, [], {}, D2); A.equal(r.druecker.ab['BB|eins'].modell, undefined); A.equal(r.druecker.ab['BB|eins'].menge, 2);
A.equal(X.auslesen(mitDrk(2, 1), zwei, [], { 'drücker zwei': [r.druecker.ab['BB|eins'].text] }, D2).druecker.ab['BB|eins'].modell, 'Zwei');
r = X.auslesen(mitDrk(2, 1, 'PZ'), zwei, [], {}, [{ k: 'PZ|x', art: 'PZ', modell: 'Eins', menge: 2 }]); A.equal(r.ergebnis.a.ab.schloss, 'PZ'); A.equal(r.druecker.ab['PZ|x'].menge, 0);
// Ausführung nicht lesbar: nichts als 0 oder geprüft ausgeben
r = X.auslesen(lang, drei, [], {}, D); A.equal(r.druecker.ab['BB|eins'], undefined); A.equal(r.druecker.anzahl, 3);
// der Raumname WC ist kein Schloss
A.equal(X.merkmale({ nr: 1, zeilen: ['1 Stück Türblatt 860x1985 mm', 'Raum: WC'] }).schloss, undefined);
A.equal(X.merkmale({ nr: 1, zeilen: ['1 Stück Türblatt 860x1985 mm', 'WC-Schloss 55'] }).schloss, 'WC');
console.log('drücker ok');
// Eine Tür fehlt ganz: Die Zarge geht an die Tür mit bestätigtem Blatt, statt zwei Türen falsch zu melden
{ const R1 = [blatt([...tuer('0020', '86,0', 'R'), '1 1 ST', ...tuer('0030', '86,0', 'L').slice(0, 7), '1 1 ST']), blatt([...zarge('0040', '86,0', '145,0', 'R'), '1 1 ST', ...zarge('0050', '86,0', '145,0', 'L'), '1 1 ST'])];
  const S3 = [w('wc', { din: 'R', schloss: 'WC' }), w('zwei', { din: 'R', schloss: 'BB' }), w('drei', { ws: 125, schloss: 'BB' })];
  r = X.auslesen(R1, S3); A.deepEqual(r.ergebnis.wc.fehlt, ['Türblatt', 'Zarge']); A.equal(r.ergebnis.zwei.ab.din, 'R'); A.equal(r.ergebnis.drei.ab.ws, 145); A.equal(r.uebrig.length, 0); }
