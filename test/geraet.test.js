const G = require('../geraet.js'), A = require('assert');
const paket = (mm, nr, art = 6) => { const d = new DataView(new ArrayBuffer(20)); [0xc0, 0x55, 0x10, art, 8].forEach((x, i) => d.setUint8(i, x)); d.setUint16(5, nr, true); d.setFloat32(7, mm / 1000, true); return d; };
A.equal(G.bosch(paket(886, 1)), 886); A.equal(G.bosch(paket(886, 1, 5)), 886); A.equal(G.bosch(paket(886, 1, 4)), 886); for (const art of [2, 3, 8, 0x0a, 0x0e, 0xf2, 0xfe]) A.equal(G.bosch(paket(886, 1, art)), null);
let f = G.doppeltFilter();
A.equal(f(886, 7, 0), false); A.equal(f(886, 7, 200), true); A.equal(f(886, 7, 9000), true); // selbe Messung noch einmal gesendet
A.equal(f(886, 8, 12000), false); // gleiches Maß, neue Messung
A.equal(f(887, 9, 15000), false); A.equal(f(887, 10, 15300), true); // zu schnell für zwei Messungen
f = G.doppeltFilter(); A.equal(f(886, 5, 0), false); A.equal(f(900, 5, 3000), false); A.equal(f(900, 5, 6000), false); // Zähler steht: gleiches Maß zählt wieder
f = G.doppeltFilter(); A.equal(f(886, 0, 0), false); A.equal(f(886, 0, 3000), false); // ohne Zähler
console.log('ok');
