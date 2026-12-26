const L=require('../logik.js'),A=require('assert');
const P=(o={})=>({id:'a',b:[887,885,890],h:[2006,2007],w:[121,123,122],boden:0,din:'L',falz:'G',band:'2',herst:'WESTAG',menge:1,modell:'CPL weiß',schloss:'BB',drk:'N',...o});
let r=L.auswerten(P());A.deepEqual([r.tuer.br,r.tuer.ho,r.zarge.nenn,r.stufe],[860,1985,125,'ok']);
r=L.auswerten(P({w:[126,128,127]}));A.equal(r.stufe,'ok');
r=L.auswerten(P({falz:'S',w:[130,130,130]}));A.deepEqual([r.tuer.br,r.tuer.ho],[834,1972]);
A.equal(L.auswerten(P({w:[93,93,93]})).zarge.nenn,80);A.equal(L.auswerten(P({falz:'S',w:[93,93,93]})).zarge,null);
A.equal(L.auswerten(P({herst:'PRÜM',w:[257,257,257]})).zarge.kuerzen,3);
A.equal(L.auswerten(P({b:[874,880,880]})).tuer,null);
r=L.auswerten(P({h:[2125,2125],boden:120}));A.equal(r.tuer.ho,1985);
r=L.auswerten(P({b:[950,950,950]}));A.equal(r.tuer,null);A.equal(r.bestellbar,false);
A.equal(L.auswerten(P({b:[950,950,950],sbr:925,sho:1985})).bestellbar,true);
A.ok(L.auswerten(P({b:[885,null,885]})).fehlt.length);
for(const[a,b]of[['0,885',885],['0.885 m',885],['88,5 cm',885],['885',885],['2.005',2005],['x',null],['',null]])A.equal(L.mm(a),b);
const j={aufschlag:30,mwst:19,abAnzahl:2,abDrkAnzahl:0,pos:[P({ekT:100,ekZ:80,mont:120,menge:2})]};let q=L.preis(j);A.deepEqual([q.netto,q.mwst,q.brutto],[708,134.52,842.52]);
A.equal(L.freigabeMoeglich(j),false);j.pos[0].ab={menge:2,herst:'WESTAG',modell:'cpl weiß',br:860,ho:1985,din:'L',falz:'G',band:'2',ws:125,schloss:'BB'};A.equal(L.freigabeMoeglich(j),true);
j.pos[0].ab.din='R';A.equal(L.freigabeMoeglich(j),false);
A.deepEqual(L.tabelleLesen('100 -5 +15\n120 115 135\n80 −0/+20\nx').tab,[[100,95,115],[120,115,135],[80,80,100]]);A.deepEqual(L.tabelleLesen('x').fehler,[1]);
// Übermaß: Breite Warnung ab Baurichtmaß + 35, Höhe über + 20, jeweils an der weitesten Stelle
{ const w = [130, 130, 130], st = o => { const v = L.auswerten(P({ w, ...o })); return [v.stufe, v.tuer?.br, v.tuer?.ho]; };
  A.deepEqual(st({ b: [900, 900, 900] }), ['ok', 860, 1985]); A.equal(st({ b: [909, 909, 909] })[0], 'ok'); A.equal(st({ b: [908, 909, 910] })[0], 'pruefen');
  A.deepEqual(st({ b: [784, 784, 784] }), ['ok', 735, 1985]); A.equal(st({ b: [785, 785, 785] })[0], 'pruefen'); A.equal(st({ b: [921, 921, 921] })[0], 'sonder');
  A.equal(st({ h: [2020, 2020] })[0], 'ok'); A.deepEqual(st({ h: [2020, 2021] }), ['pruefen', 860, 1985]); A.equal(st({ h: [2145, 2145] })[0], 'ok'); A.equal(st({ h: [2030, 2030] })[0], 'pruefen'); A.equal(st({ h: [2031, 2031] })[0], 'sonder'); }
// Wandstärke: Kürzen bis 5 mm nur ohne andere Zarge, Warnung bei höchstens 2 mm Halt
{ const z = (herst, a, b = a) => { const v = L.auswerten(P({ herst, w: [a, b, b] })); return [v.zarge?.nenn, v.zarge?.kuerzen, v.stufe]; };
  A.deepEqual(z('JELD-WEN', 138, 139), [145, 0, 'ok']); A.deepEqual(z('JELD-WEN', 137), [125, 0, 'ok']); A.deepEqual(z('JELD-WEN', 158), [165, 0, 'ok']);
  A.deepEqual(z('JELD-WEN', 116), [125, 2, 'ok']); A.deepEqual(z('JELD-WEN', 112), [100, 0, 'ok']); A.deepEqual(z('WESTAG', 97), [100, 3, 'ok']); A.deepEqual(z('JELD-WEN', 344), [330, 0, 'pruefen']); A.deepEqual(z('JELD-WEN', 342), [330, 0, 'ok']);
  A.deepEqual(z('JELD-WEN', 65), [70, 5, 'ok']); A.equal(z('JELD-WEN', 64)[0], undefined); A.ok(L.auswerten(P({ herst: 'JELD-WEN', w: [65, 65, 65] })).hinweise.some(h => /5 mm kürzen/.test(h)));
  A.deepEqual(z('ASTRA', 260), [270, 5, 'ok']); A.deepEqual(z('ASTRA', 254), [240, 0, 'pruefen']); }
// Astra und Aventüra: −5/+15, Lücke über 255 bis unter 260 mm
for (const herst of ['ASTRA', 'Aventüra']) {
  A.equal(L.auswerten(P({ herst })).zarge.nenn, 120);
  A.equal(L.auswerten(P({ herst, w: [255, 255, 255] })).zarge.nenn, 240);
  A.equal(L.auswerten(P({ herst, w: [265, 265, 265] })).zarge.nenn, 270);
  const v = L.auswerten(P({ herst, w: [257, 257, 257] }));
  A.equal(v.zarge, null); A.equal(v.bestellbar, false); A.equal(v.stufe, 'sonder');
  A.equal(L.auswerten(P({ herst, w: [257, 257, 257], sws: 250 })).bestellbar, true);
  A.equal(L.auswerten(P({ herst, w: [257, 257, 257], sws: 240 })).bestellbar, false);
}
// Bänder
A.ok(L.auswerten(P({ band: '' })).fehlt.includes('Bänder'));
A.equal(L.auswerten(P({ band: '3', w: [127, 127, 127] })).stufe, 'ok');
A.equal(L.auswerten(P({ band: '3', falz: 'S', w: [127, 127, 127] })).stufe, 'pruefen');
j.pos[0].ab.din = 'L'; A.equal(L.freigabeMoeglich(j), true); j.pos[0].ab.band = '3'; A.equal(L.freigabeMoeglich(j), false);
// Fußboden: Höhe statt Aufbau eingetragen
{ const v = L.auswerten(P({ h: [2010, 2010], boden: 2010 })); A.equal(v.stufe, 'offen'); A.ok(/2010 mm/.test(v.fehlt[0])); }
A.equal(L.auswerten(P({ boden: null })).stufe, 'offen');
A.equal(L.auswerten(P({ boden: null, bodenArt: 'N' })).fehlt[0], 'Dicke von Estrich und Belag');
A.equal(L.auswerten(P({ h: [2010, 2010], boden: 0, bodenArt: 'F' })).tuer.ho, 1985);
// Umbenennung: alte Daten samt Freigabe bleiben gültig
{ const p = P({ herst: 'JELD-WEN VZ-6', w: [127, 127, 127], ab: { menge: 1, herst: 'JELD-WEN VZ-6', modell: 'CPL weiß', br: 860, ho: 1985, din: 'L', falz: 'G', band: '2', ws: 125, schloss: 'BB' } });
  const alt = { abAnzahl: 1, abDrkAnzahl: 0, pos: [p] }; const neu = L.umziehen(JSON.parse(JSON.stringify(alt))); A.equal(L.auswerten(neu.pos[0]).zarge.nenn, 125); A.equal(L.freigabeMoeglich(neu), true);
  neu.frei = { sig: L.signatur(neu).replaceAll('JELD-WEN', 'JELD-WEN VZ-6') }; L.umziehen(neu); A.equal(neu.frei.sig, L.signatur(neu));
  A.deepEqual(L.umziehen({ eigene: { 'JELD-WEN VZ-6': { tab: [[1, 1, 1]] } } }).eigene, { 'JELD-WEN': { tab: [[1, 1, 1]] } }); L.umziehen(null); }
console.log('ok');
{ // Drücker: je Ausführung und Modell über alle Türen, Mehrmengen nur mit ausdrücklicher Bestätigung
  const d = (o = {}) => P({ w: [127, 127, 127], drk: 'J', drkModell: 'L-Form matt', ab: { menge: 1, herst: 'WESTAG', modell: 'CPL weiß', br: 860, ho: 1985, din: 'L', falz: 'G', band: '2', ws: 125, schloss: o.schloss || 'BB' }, ...o });
  A.ok(L.auswerten(P({ schloss: '' })).fehlt.includes('Schloss')); A.ok(L.auswerten(P({ drk: '' })).fehlt.includes('Drücker'));
  const x = { abAnzahl: 3, abDrkAnzahl: 3, pos: [d(), d({ id: 'b' }), d({ id: 'c', schloss: 'WC' })] };
  A.deepEqual(L.drkSoll(x.pos).map(z => [z.k, z.menge]), [['BB|l-form matt', 2], ['WC|l-form matt', 1]]);
  A.equal(L.freigabeMoeglich(x), false);
  x.abDrk = { 'BB|l-form matt': { menge: 2, modell: 'L-Form matt' }, 'WC|l-form matt': { menge: 1, modell: 'L-Form matt' } }; A.equal(L.freigabeMoeglich(x), true);
  x.abDrkAnzahl = 4; A.equal(L.freigabeMoeglich(x), false); x.drkMehr = 1; A.equal(L.freigabeMoeglich(x), true); x.abDrkAnzahl = 2; A.equal(L.freigabeMoeglich(x), false);
  x.abDrkAnzahl = 4; x.abDrk['BB|l-form matt'].menge = 1; A.equal(L.freigabeMoeglich(x), false); x.abDrk['BB|l-form matt'].menge = 2;
  x.pos[0].ab.schloss = 'PZ'; A.equal(L.freigabeMoeglich(x), false);
  const q = L.preis({ aufschlag: 0, mwst: 0, pos: [d({ ekT: 100, ekZ: 50, mont: 10 })] }); A.equal(q.voll, false);
  A.equal(L.preis({ aufschlag: 10, mwst: 0, pos: [d({ ekT: 100, ekZ: 50, ekD: 20, mont: 10 })] }).netto, 197);
}
console.log('drücker ok');
{ const fs = require('fs'), v = f => fs.readFileSync(__dirname + '/../' + f, 'utf8').match(/VERSION = (\d+)/)[1]; A.equal(v('app.js'), v('sw.js'), 'VERSION in app.js und sw.js'); }
// andere passende Zarge wählen
{ const v = L.auswerten(P({ herst: 'JELD-WEN', w: [136, 136, 136], sws: 145 })); A.deepEqual([v.zarge.nenn, v.zarge.kuerzen, v.stufe, v.alternativen[0].nenn], [145, 2, 'ok', 125]); }
