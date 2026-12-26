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
    s = s.replace(/\s+/g, ' ').trim();
    if (/^\S(?: \S){5,}$/.test(s)) s = s.replace(/ /g, ''); // gesperrt gesetzt: "Ü b e r t r a g"
    return { x: r.t[0].x, y: r.y, text: s };
  });
}
// Briefkopf, Fußzeile und Überträge entfernen, damit Positionen über Seitenwechsel zusammenhängen.
function ohneRahmen(seiten) {
  const ueberall = l => seiten.length > 1 && seiten.filter(s => s.some(q => q.text === l.text && Math.abs(q.y - l.y) < 2)).length >= Math.max(2, seiten.length * 0.8);
  return seiten.flatMap(s => {
    const k = s.findIndex(l => /^pos\b.*(artikel|material|bezeichnung|menge|text)/i.test(l.text));
    return s.slice(k + 1).filter(l => !ueberall(l) && !/^übertrag/i.test(l.text));
  });
}

// Positionsnummern am linken Rand in gleichen Schritten: 1,2,3 / 5,10,15 / 0020,0030
function bloecke(z) {
  const kand = z.map((l, i) => { const m = l.text.match(/^(?:Pos(?:ition)?\.?\s*)?0*(\d{1,4})[.)]?(?=\s|$)/i); return m ? { i, n: +m[1], x: l.x } : null; }).filter(Boolean);
  let beste = [];
  for (const schritt of [1, 5, 10, 100]) for (const start of kand.filter(k => k.n > 0 && k.n % schritt === 0)) {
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

const Z = '(\\d{2,4}(?:,\\d)?)', G = '\\s*(mm|cm)\\s+';
function masse(text) {
  const r = [], dazu = (br, ho, dritt, m) => {
    if (ho >= 1600 && ho <= 2800 && br >= 400 && br <= 1400) r.push({ br: Math.round(br), ho: Math.round(ho), dritt: dritt == null ? null : Math.round(dritt), vor: text.slice(Math.max(0, m.index - 4), m.index), nach: text.slice(m.index + m[0].length, m.index + m[0].length + 8) });
  };
  const n = s => parseFloat(s.replace(',', '.'));
  // "860 x 1985 x 145 mm", "1985/860/145", "86,0 x 198,5 cm"
  for (const m of text.matchAll(/(?<![\d.,/])(\d{2,4}(?:,\d)?)\s*(?:mm|cm)?\s*[x×*/]\s*(\d{2,4}(?:,\d)?)\s*(?:mm|cm)?(?:\s*[x×*/]\s*(\d{2,3}(?:,\d)?))?(?![\d.,]\d)/gi)) {
    let v = [m[1], m[2], m[3]].map(s => s == null ? null : n(s));
    if (Math.max(v[0], v[1]) <= 280 && (/,/.test(m[0]) || /cm/i.test(text.slice(m.index, m.index + m[0].length + 4)))) v = [v[0] * 10, v[1] * 10, v[2] == null ? null : v[2] < 60 ? v[2] * 10 : v[2]];
    dazu(Math.min(v[0], v[1]), Math.max(v[0], v[1]), v[2], m);
  }
  // "198,5 cm 86,0 cm 145,0 mm", jede Zahl mit eigener Einheit, Reihenfolge beliebig
  for (const m of text.matchAll(re('(?<![\\d.,])' + Z + G + Z + G + Z + '\\s*(mm|cm)' + E, 'giu'))) {
    const v = [[1, 2], [3, 4], [5, 6]].map(([a, b]) => n(m[a]) * (/cm/i.test(m[b]) ? 10 : 1)).sort((a, b) => a - b);
    dazu(v[1], v[2], v[0], m);
  }
  return r;
}
const HERST = { ASTRA: 'astra', 'Aventüra': 'avent(?:ü|ue|u)ra', 'PRÜM': 'pr(?:ü|ue)m', 'JELD-WEN': '(?:jeld[- ]?wen|stiba ?plus|wl10)', WESTAG: 'westag', GARANT: 'garant', 'Mosel Türen': 'mosel' };

// Was die Bestätigung zu Modell und Oberfläche sagt, zum Vergleichen durch den Menschen
function modellText(zl) {
  const benannt = zl.map(l => l.match(/^(?:design|modell|holzart|oberfläche|dekor|bekleidungsform)[^:]*:\s*(.+)/i)?.[1]).filter(Boolean);
  if (benannt.length) return benannt.join(', ');
  return zl.slice(0, 2).join(', ').replace(/^(?:Pos\.?\s*)?\d+[.)]?\s+/i, '').replace(/^\d{5,}\s+/, '').replace(/^\d+(?:,\d+)?\s*(?:stück|stck|stk|st)\b\s*/i, '')
    .replace(/\d{2,4}(?:,\d)?\s*(?:mm|cm)?\s*[x×*/]\s*\d[\d,x×*/ ]*(?:mm|cm)?/gi, '').replace(/\bdin[ -]*(?:links|rechts|l|r)\b/gi, '').replace(/\s\d+,\d{2}(?=,|\s|$)/g, '').replace(/\s+/g, ' ').replace(/(?:\s*,)+/g, ',').replace(/[ ,]+$/, '').trim();
}
const ausfuehrung = t => [...t.matchAll(re(W + '(?:(bb|buntbart\\p{L}*)|(wc|bad(?:ezimmer|ezellen)?-?schlo(?:ss|ß))|(pz|profilzylinder\\p{L}*))' + E, 'giu'))].map(x => x[1] ? 'BB' : x[2] ? 'WC' : 'PZ');
function merkmale(b, eigene = []) {
  // Paketzeilen wiederholen Teilmengen, Verstellbereiche nennen fremde Wandstärken.
  const zl = b.zeilen.filter(l => !/^paket\b/i.test(l) && !/verstellbereich|\/\s*\+\s*\d/i.test(l));
  const t = zl.join(' '), kopf = zl.slice(0, 3).join(' '), e = { nr: b.nr, text: b.zeilen.join('\n') };
  const wo = q => { const i = kopf.search(re(q)); return i < 0 ? Infinity : i; };
  const iz = wo('zarge'), it = wo('(?:tür(?:blatt|blätter|en)?|' + W + 'tb)' + E), zub = wo('drücker|garnitur|rosette|schloss(?!.*tür)|dichtung|kleb|schaum');
  if (/türelement|komplettelement/i.test(kopf) || (it < iz && iz < Infinity && /(?:inkl\.?|incl\.?|einschl\.?|mit|und|\+)\s*(?:\S+\s){0,2}\S*zarge/i.test(kopf))) e.art = 'element';
  else e.art = Math.min(iz, it) === Infinity || zub < Math.min(iz, it) ? 'sonst' : iz < it ? 'zarge' : 'tuer';
  const m = masse(t);
  e.br = eindeutig(m.map(x => x.br)); e.ho = eindeutig(m.map(x => x.ho));

  const din = [];
  for (const x of t.matchAll(re(W + '(?:din[ -]*)?(links|rechts)' + E + '|' + W + 'din[ -]*(li|re|l|r)' + E, 'giu'))) din.push((x[1] || x[2])[0].toUpperCase());
  for (const x of m) { const v = x.vor.match(re(W + '(li|re|l|r)\\s*$')), n = x.nach.match(/^\s*(?:mm)?\s*(li|re|l|r)(?![\p{L}\d])/iu); for (const q of [v, n]) if (q) din.push(q[1][0].toUpperCase()); }
  for (const x of t.matchAll(re('richtung\\s*:?\\s*(links|rechts|li|re|l|r)' + E, 'giu'))) din.push(x[1][0].toUpperCase());
  e.din = eindeutig(din);
  const falz = []; for (const x of t.matchAll(/(ungef[aä]lzt|stumpf)|gef[aä]lzt/giu)) falz.push(x[1] ? 'S' : 'G'); e.falz = eindeutig(falz);
  const band = []; for (const x of t.matchAll(re(W + 'v\\s?-?(3400|0020|0026|4400)(?!\\d)', 'giu'))) band.push(x[1] === '3400' || x[1] === '0020' ? '2' : '3'); e.band = eindeutig(band);
  // V 0020 und V 0026 WF sind laut SIMONSWERK Flügelteile nur für gefälzte Türen.
  if (!falz.length && re(W + 'v\\s?-?(0020|0026)(?!\\d)').test(t)) e.falz = 'G';

  const menge = []; for (const x of t.matchAll(/(?<![\d.,])(\d{1,3})(?:,0+)?\s*(?:stück|stck|stk|st)(?![\p{L}\d])/giu)) menge.push(+x[1]); e.menge = eindeutig(menge);
  if (e.art !== 'tuer') {
    const ws = m.filter(x => x.dritt >= 60 && x.dritt <= 700).map(x => x.dritt);
    for (const x of t.matchAll(re(W + '(?:ws|wd|mw|wandst(?:ä|ae)rke|wanddicke|maulweite)\\s*[:=.]?\\s*(\\d{2,3})(?!\\d)', 'giu'))) ws.push(+x[1]);
    e.ws = eindeutig(ws);
  }
  const h = Object.entries(HERST).filter(([, r]) => re(W + r + E).test(t)).map(([n]) => n);
  for (const n of eigene) if (!(n in HERST) && t.toLowerCase().includes(n.toLowerCase())) h.push(n);
  e.herst = eindeutig(h);
  // WC zählt nur in einer Zeile mit „Schloss“, sonst könnte es der Raumname sein.
  if (e.art === 'tuer' || e.art === 'element') {
    const s = zl.filter(l => /schloss|schloß/i.test(l)).join(' ');
    e.schloss = eindeutig(s && ausfuehrung(s).length ? ausfuehrung(s) : ausfuehrung(t).filter(x => x !== 'WC'));
  }
  if (e.art === 'sonst' && /drücker|türgriff|rosettengarnitur|schildgarnitur|(?:bb|wc|pz)[- ]?garnitur/i.test(kopf) && !/drückerstift/i.test(kopf)) {
    e.art = 'druecker';
    const d = zl.filter(l => /\p{L}{3}/u.test(l)).slice(0, 3);
    e.fuer = eindeutig(ausfuehrung(d.join(' ')));
    e.modell = d.slice(0, 2).join(' ').replace(/^(?:[\d.]+\s+)+(?=\D)/, '').replace(re(W + '(?:bb|wc|pz)(?:[- ]?(?:garnitur|gelocht|lochung))?' + E, 'giu'), '').replace(/\s+/g, ' ').replace(/(?:\s*,)+/g, ',').replace(/[ ,]+$/, '').trim();
  } else e.modell = modellText(zl);
  return e;
}
const worte = s => String(s || '').toLowerCase().match(/[\p{L}\d]+/gu) || [];
const enthaelt = (text, gesucht) => { const w = new Set(worte(text)), g = worte(gesucht); return g.length > 0 && g.every(x => w.has(x)); };

const PRUEF = { tuer: ['br', 'ho', 'din', 'falz', 'band', 'herst', 'schloss'], zarge: ['br', 'ho', 'din', 'falz', 'band', 'herst', 'ws'], element: ['br', 'ho', 'din', 'falz', 'band', 'herst', 'ws', 'schloss'] };
function punkte(e, s, raum) {
  let falsch = 0, gut = 0;
  for (const k of PRUEF[e.art]) if (e[k] != null && s[k] != null) e[k] === s[k] ? gut++ : falsch++;
  if (raum && enthaelt(e.text, raum)) gut += 5;
  if (s.modell && enthaelt(e.text, s.modell)) gut++;
  return gut - falsch * 3;
}
// soll: [{id, raum, menge, br, ho, din, falz, band, herst, ws, modell}]
// bekannt: { modell im Aufmaß: [Wortlaut der Bestätigung, der schon einmal bestätigt wurde] }
function zuordnen(eintraege, soll, bekannt = {}) {
  const wahl = Object.fromEntries(soll.map(s => [s.id, {}])), offen = new Set();
  for (const teil of ['tuer', 'zarge']) {
    const pool = eintraege.filter(e => e.art === teil || e.art === 'element').map(e => ({ e, rest: e.menge, hat: [] }));
    const paare = []; for (const q of pool) for (const s of soll) paare.push({ q, s, p: punkte(q.e, s, s.raum) + (teil === 'zarge' && wahl[s.id].tuer ? 2.5 : 0) }); // Zarge zuerst zu Türen, deren Blatt bestätigt ist
    paare.sort((a, b) => b.p - a.p);
    for (const { q, s } of paare) {
      if (wahl[s.id][teil] || (q.hat.length && (q.rest == null || q.rest < s.menge))) continue;
      wahl[s.id][teil] = q; q.hat.push(s); if (q.rest != null) q.rest -= s.menge;
    }
    for (const q of pool) if (!q.hat.length) offen.add(q.e);
  }
  const ergebnis = {};
  for (const s of soll) {
    const t = wahl[s.id].tuer, z = wahl[s.id].zarge, ab = {}, teile = [t, z].filter(Boolean); let modell = '';
    // Tür und Zarge müssen beide stimmen: weicht eine ab, wird der abweichende Wert übernommen.
    const setze = (k, werte) => { const v = werte.filter(x => x != null); if (v.length) ab[k] = v.find(x => x !== s[k]) ?? v[0]; };
    if (t && z) {
      for (const k of ['din', 'br', 'ho', 'band', 'falz', 'herst']) setze(k, teile.map(q => q.e[k]));
      // Drehrichtung und Größe müssen bei beiden Teilen gelesen sein, sonst bleibt das Feld offen.
      for (const k of ['din', 'br', 'ho']) if (ab[k] === s[k] && teile.some(q => q.e[k] == null)) delete ab[k];
      if (z.e.ws != null) ab.ws = z.e.ws;
      if (t.e.schloss != null) ab.schloss = t.e.schloss;
      if (teile.every(q => q.rest != null)) {
        const m = teile.map(q => q.hat.at(-1) === s || q.rest < 0 ? s.menge + q.rest : s.menge); ab.menge = m.find(x => x !== s.menge) ?? s.menge;
      }
      modell = [...new Set(teile.map(q => q.e.modell))].join(' | ');
      if (s.modell && (teile.every(q => enthaelt(q.e.text, s.modell)) || bekannt[s.modell.toLowerCase()]?.includes(modell))) ab.modell = s.modell;
    }
    ergebnis[s.id] = { ab, modell, quelle: [...new Set(teile.map(q => q.e.text))].join('\n\n'), fehlt: [!t && 'Türblatt', !z && 'Zarge'].filter(Boolean) };
  }
  return { ergebnis, uebrig: [...offen], sonst: eintraege.filter(e => e.art === 'sonst') };
}
// soll: [{k, art, modell, menge}] aus Logik.drkSoll. Liefert je Schlüssel, was bestätigt ist.
function drueckerZuordnen(eintraege, soll, bekannt = {}) {
  const alle = eintraege.filter(e => e.art === 'druecker'), rest = new Set(alle), ab = {}, unklar = alle.some(e => !e.fuer);
  const summe = l => l.some(e => e.menge == null) ? null : l.reduce((s, e) => s + e.menge, 0);
  const passt = (e, s) => s.modell && (enthaelt(e.text, s.modell) || bekannt['drücker ' + s.modell.toLowerCase()]?.includes(e.modell));
  const nimm = (s, l, sicher) => { l.forEach(e => rest.delete(e)); const m = summe(l); ab[s.k] = { ...(m == null ? {} : { menge: m }), ...(sicher ? { modell: s.modell } : {}), text: [...new Set(l.map(e => e.modell))].join(' | ') }; };
  for (const s of soll) { const l = [...rest].filter(e => e.fuer === s.art && passt(e, s)); if (l.length) nimm(s, l, true); }
  // Anderer Wortlaut: Menge übernehmen, das Modell bestätigt der Mensch.
  for (const s of soll) if (!ab[s.k]) {
    const l = [...rest].filter(e => e.fuer === s.art), e = l.find(x => x.menge === s.menge) || l[0];
    if (e) nimm(s, [e], false); else if (!unklar) ab[s.k] = { menge: 0, text: '' };
  }
  return { ab, anzahl: summe(alle), uebrig: [...rest] };
}
// Prüft die Bestätigung gegen sich selbst, unabhängig vom Aufmaß.
// ohneDruecker: laut Aufmaß bekommt mindestens eine Tür keinen Drücker, dann sind zu wenige normal.
function widersprueche(eintraege, ohneDruecker) {
  const r = [], summe = l => l.some(e => e.menge == null) ? null : l.reduce((s, e) => s + e.menge, 0), z = (n, e, m) => `${n === 0 ? 'keine' : n} ${n === 1 ? e : m}`;
  const tueren = eintraege.filter(e => e.art === 'tuer' || e.art === 'element'), zargen = eintraege.filter(e => e.art === 'zarge' || e.art === 'element'), drk = eintraege.filter(e => e.art === 'druecker');
  const t = summe(tueren), g = summe(zargen), d = summe(drk);
  if (t != null && g != null && t !== g) r.push(`${z(t, 'Tür', 'Türen')}, aber ${z(g, 'Zarge', 'Zargen')}.`);
  if (!drk.length || t == null || d == null) return r;
  if (d > t || (d < t && !ohneDruecker)) r.push(`${z(t, 'Tür', 'Türen')}, aber ${z(d, 'Drückergarnitur', 'Drückergarnituren')}.`);
  if (tueren.some(e => !e.schloss) || drk.some(e => !e.fuer)) return r;
  for (const [k, n] of [['BB', 'Buntbart'], ['WC', 'WC'], ['PZ', 'Profilzylinder']]) {
    const s = summe(tueren.filter(e => e.schloss === k)), x = summe(drk.filter(e => e.fuer === k));
    if (x > s || (x < s && !ohneDruecker)) r.push(`${z(x, 'Drückergarnitur', 'Drückergarnituren')} für ${n}, aber ${z(s, 'Tür', 'Türen')} mit diesem Schloss.`);
  }
  return r;
}
function auslesen(seiten, soll, eigene, bekannt, drkSoll = []) {
  const roh = seiten.map(zeilen), text = roh.flat().map(l => l.text).join('\n');
  const eintraege = bloecke(ohneRahmen(roh)).map(x => merkmale(x, eigene));
  return { text, lieferschein: /lieferschein/i.test(text.replace(/ /g, '')) && !/auftragsbest[äa]tigung/i.test(text.replace(/ /g, '')), eintraege, ...zuordnen(eintraege, soll, bekannt), druecker: drueckerZuordnen(eintraege, drkSoll, bekannt) };
}
async function pdfSeiten(datei) {
  const pdf = await import('./pdf/pdf.min.mjs');
  pdf.GlobalWorkerOptions.workerSrc = new URL('pdf/pdf.worker.min.mjs', document.baseURI).href;
  const auftrag = pdf.getDocument({ data: new Uint8Array(await datei.arrayBuffer()), isEvalSupported: false });
  try { const d = await auftrag.promise, s = []; for (let i = 1; i <= d.numPages; i++) s.push((await (await d.getPage(i)).getTextContent()).items.filter(x => 'str' in x)); return s; }
  finally { auftrag.destroy(); }
}
const api = { zeilen, bloecke, merkmale, masse, zuordnen, drueckerZuordnen, widersprueche, auslesen, pdfSeiten };
if (typeof module !== 'undefined') module.exports = api; else window.AB = api;
}
