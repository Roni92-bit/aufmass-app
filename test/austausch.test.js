const X = require('../austausch.js'), A = require('assert');
const kopie = o => JSON.parse(JSON.stringify(o)), datei = S => X.lesen(JSON.stringify({ aufmass: 1, daten: S }));
const pos = [{ id: 'a1', b: [885, 885, 885], h: [2005, 2005], w: [125, 125, 125], menge: 1, falz: 'G', band: '2', din: 'L', herst: 'WESTAG', ab: {} }];
const neu = (g, o = {}) => ({ id: 'p1', updated: 10, vv: { [g]: 1 }, name: 'Haus', haendlerIds: [], aufschlag: 25, mwst: 19, pos: kopie(pos), ...o });
const aendern = (S, g, o) => { const p = S.p1; Object.assign(p, o); p.updated++; p.vv[g] = (p.vv[g] || 0) + 1; };

let H = { p1: neu('h') }, PC = {};
A.deepEqual(X.einspielen(PC, datei(H), 'c').neu, ['Haus']);
aendern(PC, 'c', { kunde: 'Muster' });
A.deepEqual(X.einspielen(H, datei(PC), 'h').aktualisiert, ['Haus']); A.equal(H.p1.kunde, 'Muster');
A.equal(X.einspielen(H, datei(PC), 'h').gleich, 1);
const alteDatei = datei(PC); aendern(H, 'h', { name: 'Haus 2' });
A.deepEqual(X.einspielen(H, alteDatei, 'h').hierNeuer, ['Haus 2']); A.equal(H.p1.name, 'Haus 2');
// auf beiden Geräten geändert: nichts still überschreiben
aendern(PC, 'c', { name: 'Büro' });
let r = X.einspielen(H, datei(PC), 'h'); A.equal(r.beide.length, 1); A.equal(H.p1.name, 'Haus 2');
X.entscheiden(H, r.beide[0], true, 'h'); A.equal(H.p1.name, 'Büro'); A.deepEqual(X.einspielen(PC, datei(H), 'c').aktualisiert, ['Büro']);
// gelöscht
aendern(H, 'h', { del: true }); A.deepEqual(X.einspielen(PC, datei(H), 'c').geloescht, ['Büro']);
// gleicher Großhändler, zwei Kennungen
const c = (g, id, m) => ({ id: 'einstellungen', updated: 5, vv: { [g]: 1 }, firma: '', eigene: {}, haendler: [{ id, name: 'X', mail: m }] });
H = { p1: neu('h', { haendlerIds: ['h1'] }), einstellungen: c('h', 'h1', 'a@b.de') }; PC = { einstellungen: c('c', 'h9', 'A@b.de') };
X.einspielen(PC, datei(H), 'c'); A.equal(PC.einstellungen.haendler.length, 1); A.deepEqual(PC.p1.haendlerIds, ['h9']);
X.einspielen(H, datei(PC), 'h'); A.deepEqual([H.einstellungen.haendler[0].id, H.p1.haendlerIds[0]], ['h9', 'h9']);
// fremde Inhalte
A.throws(() => X.lesen('{}')); A.throws(() => X.lesen('hallo'));
const boese = datei({ p2: neu('h', { id: 'p2', pos: [{ id: 'a', menge: '<img>', b: ['<b>'], din: '"x' }] }), x: { id: 'p"3', pos: [] } }).projekte;
A.equal(boese.length, 1); A.deepEqual([boese[0].pos[0].menge, boese[0].pos[0].b[0], boese[0].pos[0].din], [1, null, '']);
console.log('ok');
{ const p = { ...neu('h'), abDrkAnzahl: 1, drkMehr: 0, abDrk: { 'BB|eins': { menge: 1, modell: 'Eins', text: 'Eins' } }, pos: [{ ...pos[0], schloss: 'BB', drk: 'J', drkModell: 'Eins', ekD: 12, ab: { schloss: 'BB' } }] }, q = datei({ p1: p }).projekte[0];
  A.deepEqual(q.abDrk, p.abDrk); A.equal(q.abDrkAnzahl, 1); A.deepEqual([q.pos[0].schloss, q.pos[0].drk, q.pos[0].drkModell, q.pos[0].ekD, q.pos[0].ab.schloss], ['BB', 'J', 'Eins', 12, 'BB']); }
