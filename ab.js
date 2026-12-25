// Liest Auftragsbestätigungen (PDF-Text) und ordnet sie den Türen des Aufmaßes zu.
// Grundsatz: Nur Eindeutiges wird übernommen. Alles andere bleibt offen und muss von Hand geprüft werden.
{
const W = '(?<![\\p{L}\\d])', E = '(?![\\p{L}\\d])';
const re = (s, f = 'iu') => new RegExp(s, f);
const eindeutig = l => { const s = [...new Set(l)]; return s.length === 1 ? s[0] : null; };

// Textstücke aus pdf.js -> Zeilen mit x-Position
function zeilen(items) {
  const reihen = [];
  for (const i of items) {
    if (!i.str.trim()) continue;
    const x = i.transform[4], y = i.transform[5], h = Math.abs(i.transform[3]) || i.height || 10;
    let r = reihen.find(r => Math.abs(r.y - y) < h * 0.35);
    if (!r) reihen.push(r = { y, t: [] });
    r.t.push({ x, b: i.width, h, s: i.str });
  }
  return reihen.sort((a, b) => b.y - a.y).map(r => {
    r.t.sort((a, b) => a.x - b.x); let s = '', ende = null;
    for (const t of r.t) { if (ende !== null && t.x - ende > t.h * 0.15) s += ' '; s += t.s; ende = t.x + t.b; }
    return { x: r.t[0].x, text: s.replace(/\s+/g, ' ').trim() };
  });
}

// Positionsnummern 1,2,3 / 10,20,30 / 100,200 am linken Rand
function bloecke(z) {
  const kand = z.map((l, i) => { const m = l.text.match(/^(?:Pos(?:ition)?\.?\s*)?0*(\d{1,4})[.)]?(?=\s|$)/i); return m ? { i, n: +m[1], x: l.x } : null; }).filter(Boolean);
  let beste = [];
  for (const schritt of [1, 10, 100]) for (const start of kand.filter(k => k.n === schritt)) {
    const kette = [start];
    for (const k of kand) if (k.i > kette.at(-1).i && k.n === kette.at(-1).n + schritt && Math.abs(k.x - start.x) < 12) kette.push(k);
    if (kette.length > beste.length) beste = kette;
  }
  return beste.map((k, j) => {
    let l = z.slice(k.i, beste[j + 1]?.i ?? z.length).map(q => q.text);
    const schluss = l.findIndex((t, i) => i && /^(zwischensumme|gesamt|summe|netto|warenwert|übertrag|mwst|zzgl|zahlungsbed|lieferbed)/i.test(t));
    if (schluss > 0 && j === beste.length - 1) l = l.slice(0, schluss);
    return { nr: k.n, zeilen: l, text: l.join(' ') };
  });
}

function masse(text) {
  const r = [];
  for (const m of text.matchAll(/(?<![\d.,])(\d{2,4}(?:,\d)?)\s*(?:mm|cm)?\s*[x×*/]\s*(\d{2,4}(?:,\d)?)\s*(?:mm|cm)?(?:\s*[x×*/]\s*(\d{2,3}(?:,\d)?))?(?![\d.,]\d)/gi)) {
    let v = [m[1], m[2], m[3]].map(s => s == null ? null : parseFloat(s.replace(',', '.')));
    const cm = Math.max(v[0], v[1]) >= 170 && Math.max(v[0], v[1]) <= 260;
    if (cm) v = [v[0] * 10, v[1] * 10, v[2] == null ? null : /cm/i.test(m[0]) || v[2] < 60 ? v[2] * 10 : v[2]];
    const ho = Math.max(v[0], v[1]), br = Math.min(v[0], v[1]);
    if (ho >= 1600 && ho <= 2800 && br >= 400 && br <= 1400) r.push({ br: Math.round(br), ho: Math.round(ho), dritt: v[2] == null ? null : Math.round(v[2]), vor: text.slice(Math.max(0, m.index - 4), m.index), nach: text.slice(m.index + m[0].length, m.index + m[0].length + 8) });
  }
  return r;
}
const HERST = { ASTRA: 'astra', 'Aventüra': 'avent(?:ü|ue|u)ra', 'PRÜM': 'pr(?:ü|ue)m', 'JELD-WEN VZ-6': 'jeld[- ]?wen', WESTAG: 'westag', GARANT: 'garant', 'Mosel Türen': 'mosel' };

function merkmale(b, eigene = []) {
  const t = b.text, e = { nr: b.nr, text: b.zeilen.join('\n') };
  const iz = t.search(re('zarge')), it = t.search(re(W + '(?:(?:zimmer|innen|wohnraum|holz|normal)?tür(?:blatt|blätter|en)?|tb)' + E));
  if (/türelement|komplettelement|zimmertürelement/i.test(t) || (it >= 0 && iz >= 0 && /(?:inkl\.?|incl\.?|einschl\.?|mit|und|\+)\s*(?:\S+\s){0,2}\S*zarge/i.test(t) && it < iz)) e.art = 'element';
  else e.art = iz < 0 && it < 0 ? 'sonst' : it < 0 || (iz >= 0 && iz < it) ? 'zarge' : 'tuer';
  const m = masse(t);
  e.br = eindeutig(m.map(x => x.br)); e.ho = eindeutig(m.map(x => x.ho));

  const din = [];
  for (const x of t.matchAll(re(W + '(?:din[ -]*)?(links|rechts)' + E + '|' + W + 'din[ -]*(li|re|l|r)' + E, 'giu'))) din.push((x[1] || x[2])[0].toUpperCase());
  for (const x of m) { const v = x.vor.match(re(W + '(li|re|l|r)\\s*$')), n = x.nach.match(/^\s*(?:mm)?\s*(li|re|l|r)(?![\p{L}\d])/iu); for (const q of [v, n]) if (q) din.push(q[1][0].toUpperCase()); }
  e.din = eindeutig(din);
  const falz = []; for (const x of t.matchAll(/(ungef[aä]lzt|stumpf)|gef[aä]lzt/giu)) falz.push(x[1] ? 'S' : 'G'); e.falz = eindeutig(falz);
  const band = []; for (const x of t.matchAll(re(W + 'v\\s?-?(3400|0020|0026|4400)(?!\\d)', 'giu'))) band.push(x[1] === '3400' || x[1] === '0020' ? '2' : '3'); e.band = eindeutig(band);

  const menge = []; for (const x of t.matchAll(/(?<![\d.,])(\d{1,3})(?:,0+)?\s*(?:stück|stck|stk|st)(?![\p{L}\d])/giu)) menge.push(+x[1]); e.menge = eindeutig(menge);
  if (e.art !== 'tuer') {
    const ws = m.filter(x => x.dritt >= 60 && x.dritt <= 700).map(x => x.dritt);
    for (const x of t.matchAll(re(W + '(?:ws|wd|mw|wandst(?:ä|ae)rke|wanddicke|maulweite)\\s*[:=.]?\\s*(\\d{2,3})(?!\\d)', 'giu'))) ws.push(+x[1]);
    e.ws = eindeutig(ws);
  }
  const h = Object.entries(HERST).filter(([, r]) => re(W + r + E).test(t)).map(([n]) => n);
  for (const n of eigene) if (!(n in HERST) && t.toLowerCase().includes(n.toLowerCase())) h.push(n);
  e.herst = eindeutig(h);
  return e;
}
const worte = s => String(s || '').toLowerCase().match(/[\p{L}\d]+/gu) || [];
const enthaelt = (text, gesucht) => { const w = new Set(worte(text)), g = worte(gesucht); return g.length > 0 && g.every(x => w.has(x)); };

const PRUEF = { tuer: ['br', 'ho', 'din', 'falz', 'band', 'herst'], zarge: ['br', 'ho', 'din', 'falz', 'band', 'herst', 'ws'], element: ['br', 'ho', 'din', 'falz', 'band', 'herst', 'ws'] };
function punkte(e, s, raum) {
  let falsch = 0, gut = 0;
  for (const k of PRUEF[e.art]) if (e[k] != null && s[k] != null) e[k] === s[k] ? gut++ : falsch++;
  if (raum && enthaelt(e.text, raum)) gut += 5;
  if (s.modell && enthaelt(e.text, s.modell)) gut++;
  return gut - falsch * 3;
}
// soll: [{id, raum, menge, br, ho, din, falz, band, herst, ws, modell}]
function zuordnen(eintraege, soll) {
  const wahl = Object.fromEntries(soll.map(s => [s.id, {}])), offen = new Set();
  for (const teil of ['tuer', 'zarge']) {
    const pool = eintraege.filter(e => e.art === teil || e.art === 'element').map(e => ({ e, rest: e.menge, hat: [] }));
    const paare = []; for (const q of pool) for (const s of soll) paare.push({ q, s, p: punkte(q.e, s, s.raum) });
    paare.sort((a, b) => b.p - a.p);
    for (const { q, s } of paare) {
      if (wahl[s.id][teil] || (q.hat.length && (q.rest == null || q.rest < s.menge))) continue;
      wahl[s.id][teil] = q; q.hat.push(s); if (q.rest != null) q.rest -= s.menge;
    }
    for (const q of pool) if (!q.hat.length) offen.add(q.e);
  }
  const ergebnis = {};
  for (const s of soll) {
    const t = wahl[s.id].tuer, z = wahl[s.id].zarge, ab = {}, teile = [t, z].filter(Boolean);
    // Tür und Zarge müssen beide stimmen: weicht eine ab, wird der abweichende Wert übernommen.
    const setze = (k, werte) => { const v = werte.filter(x => x != null); if (v.length) ab[k] = v.find(x => x !== s[k]) ?? v[0]; };
    if (t && z) {
      for (const k of ['din', 'br', 'ho', 'band', 'falz', 'herst']) setze(k, teile.map(q => q.e[k]));
      // Drehrichtung und Größe müssen bei beiden Teilen gelesen sein, sonst bleibt das Feld offen.
      for (const k of ['din', 'br', 'ho']) if (ab[k] === s[k] && teile.some(q => q.e[k] == null)) delete ab[k];
      if (z.e.ws != null) ab.ws = z.e.ws;
      if (teile.every(q => q.rest != null)) {
        const m = teile.map(q => q.hat.at(-1) === s || q.rest < 0 ? s.menge + q.rest : s.menge); ab.menge = m.find(x => x !== s.menge) ?? s.menge;
      }
      if (s.modell && teile.every(q => enthaelt(q.e.text, s.modell))) ab.modell = s.modell;
    }
    ergebnis[s.id] = { ab, quelle: [...new Set(teile.map(q => q.e.text))].join('\n\n'), fehlt: [!t && 'Türblatt', !z && 'Zarge'].filter(Boolean) };
  }
  return { ergebnis, uebrig: [...offen], sonst: eintraege.filter(e => e.art === 'sonst') };
}
function auslesen(seiten, soll, eigene) {
  const z = seiten.flatMap((s, i) => zeilen(s).map(l => ({ ...l, seite: i }))), b = bloecke(z);
  return { text: z.map(l => l.text).join('\n'), eintraege: b.map(x => merkmale(x, eigene)), ...zuordnen(b.map(x => merkmale(x, eigene)), soll) };
}
async function pdfSeiten(datei) {
  const pdf = await import('./pdf/pdf.min.mjs');
  pdf.GlobalWorkerOptions.workerSrc = new URL('pdf/pdf.worker.min.mjs', document.baseURI).href;
  const auftrag = pdf.getDocument({ data: new Uint8Array(await datei.arrayBuffer()), isEvalSupported: false });
  try { const d = await auftrag.promise, s = []; for (let i = 1; i <= d.numPages; i++) s.push((await (await d.getPage(i)).getTextContent()).items.filter(x => 'str' in x)); return s; }
  finally { auftrag.destroy(); }
}
const api = { zeilen, bloecke, merkmale, masse, zuordnen, auslesen, pdfSeiten };
if (typeof module !== 'undefined') module.exports = api; else window.AB = api;
}
