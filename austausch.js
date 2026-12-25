// Übertragung per Datei zwischen Handy und PC.
// Jeder Eintrag führt je Gerät einen Zähler (vv). So ist erkennbar, ob ein Stand auf dem
// anderen aufbaut oder ob auf beiden Geräten getrennt weitergearbeitet wurde.
{
const zahl = v => typeof v === 'number' && isFinite(v) ? v : null;
const text = v => typeof v === 'string' ? v : '';
const wort = v => typeof v === 'string' && /^[a-z0-9]+$/.test(v);
const aus = (v, l) => l.includes(v) ? v : '';
const worte = v => (Array.isArray(v) ? v : []).filter(x => typeof x === 'string');
const liste = (v, n) => Array.from({ length: n }, (_, i) => zahl(v?.[i]));
const zaehler = v => Object.fromEntries(Object.entries(v || {}).filter(([k, n]) => wort(k) && zahl(n) !== null));

function position(x) {
  const a = x.ab || {}, ab = {};
  for (const k of ['menge', 'br', 'ho', 'ws']) if (zahl(a[k]) !== null) ab[k] = a[k];
  for (const k of ['herst', 'modell']) if (text(a[k])) ab[k] = a[k];
  for (const [k, l] of [['din', ['L', 'R']], ['falz', ['G', 'S']], ['band', ['2', '3']], ['schloss', ['BB', 'WC', 'PZ']]]) if (aus(a[k], l)) ab[k] = a[k];
  return { id: x.id, raum: text(x.raum), b: liste(x.b, 3), h: liste(x.h, 2), w: liste(x.w, 3), bodenArt: aus(x.bodenArt, ['F', 'N']), boden: zahl(x.boden), din: aus(x.din, ['L', 'R']), falz: aus(x.falz, ['G', 'S']) || 'G', band: aus(x.band, ['2', '3']), schloss: aus(x.schloss, ['BB', 'WC', 'PZ']), drk: aus(x.drk, ['J', 'N']), drkModell: text(x.drkModell), ekD: zahl(x.ekD),
    herst: text(x.herst), modell: text(x.modell), menge: Math.max(1, zahl(x.menge) || 1), ekT: zahl(x.ekT), ekZ: zahl(x.ekZ), mont: zahl(x.mont), sbr: zahl(x.sbr), sho: zahl(x.sho), sws: zahl(x.sws), ab, ...(text(x.abz) ? { abz: x.abz, abm: text(x.abm), abq: worte(x.abq), abf: worte(x.abf) } : {}) };
}
const abDrk = d => Object.fromEntries(Object.entries(d && typeof d === 'object' ? d : {}).filter(([k, v]) => /^(BB|WC|PZ)?\|/.test(k) && v).map(([k, v]) => [k, { ...(zahl(v.menge) !== null ? { menge: v.menge } : {}), ...(text(v.modell) ? { modell: v.modell } : {}), text: text(v.text) }]));
// Nur bekannte Felder mit passendem Typ übernehmen, die Datei kommt von außen.
function projekt(d) {
  if (!d || !/^p[a-z0-9]+$/.test(d.id) || !Array.isArray(d.pos) || !d.pos.every(x => wort(x?.id))) return null;
  return { id: d.id, updated: zahl(d.updated) || 0, vv: zaehler(d.vv), name: text(d.name), kunde: text(d.kunde), adresse: text(d.adresse), haendlerIds: (Array.isArray(d.haendlerIds) ? d.haendlerIds : []).filter(wort),
    aufschlag: zahl(d.aufschlag) ?? 0, mwst: zahl(d.mwst) ?? 19, frei: d.frei && zahl(d.frei.am) !== null ? { am: d.frei.am, sig: text(d.frei.sig) } : null, abAnzahl: zahl(d.abAnzahl), abDrkAnzahl: zahl(d.abDrkAnzahl), drkMehr: zahl(d.drkMehr), abDrk: abDrk(d.abDrk), ...(d.abPdf ? { abPdf: { name: text(d.abPdf.name), lieferschein: d.abPdf.lieferschein === true, gelesen: text(d.abPdf.gelesen), wider: worte(d.abPdf.wider), uebrig: worte(d.abPdf.uebrig), sonst: worte(d.abPdf.sonst) } } : {}), pos: d.pos.map(position), ...(d.del === true ? { del: true } : {}) };
}
function einstellungen(d) {
  const eigene = {};
  for (const [n, h] of Object.entries(d?.eigene || {})) {
    const tab = (Array.isArray(h?.tab) ? h.tab : []).filter(z => Array.isArray(z) && z.length === 3 && z.every(v => zahl(v) !== null));
    if (tab.length && n !== '__proto__') eigene[n] = { tab };
  }
  return { id: 'einstellungen', updated: zahl(d?.updated) || 0, vv: zaehler(d?.vv), firma: text(d?.firma), eigene, modelle: Object.fromEntries(Object.entries(d?.modelle || {}).filter(([k]) => k !== '__proto__').map(([k, v]) => [k, worte(v)])), haendler: (Array.isArray(d?.haendler) ? d.haendler : []).filter(h => wort(h?.id) && text(h.name) && text(h.mail)).map(h => ({ id: h.id, name: h.name, mail: h.mail })) };
}
function vergleich(a, b) { // hier, datei
  let hier = false, datei = false;
  for (const k of new Set([...Object.keys(a.vv || {}), ...Object.keys(b.vv || {})])) {
    const x = a.vv?.[k] || 0, y = b.vv?.[k] || 0; if (x > y) hier = true; if (y > x) datei = true;
  }
  if (hier && datei) return 'beide';
  if (hier) return 'hier'; if (datei) return 'datei';
  return a.updated === b.updated ? 'gleich' : 'beide';
}
const summe = (a = {}, b = {}) => { const r = { ...a }; for (const k in b) r[k] = Math.max(r[k] || 0, b[k]); return r; };

function lesen(inhalt) {
  const j = JSON.parse(inhalt); if (j?.aufmass !== 1 || !j.daten || typeof j.daten !== 'object') throw new Error('keine Aufmaß-Datei');
  return { projekte: Object.values(j.daten).filter(d => d?.id !== 'einstellungen').map(projekt).filter(Boolean), cfg: j.daten.einstellungen ? einstellungen(j.daten.einstellungen) : null };
}
// Ändert S. Liefert, was geschah; über "beide" entscheidet der Mensch.
function einspielen(S, datei, geraet) {
  const r = { neu: [], aktualisiert: [], geloescht: [], hierNeuer: [], beide: [], gleich: 0 };
  const alt = S.einstellungen, f = datei.cfg;
  let cfg = alt;
  if (f) {
    const v = alt ? vergleich(alt, f) : 'datei';
    if (v === 'datei') cfg = f;
    else if (v === 'beide') {
      const haendler = [...(alt.haendler || [])];
      for (const h of f.haendler) if (!haendler.some(x => x.id === h.id || x.mail.toLowerCase() === h.mail.toLowerCase())) haendler.push(h);
      cfg = { ...alt, firma: alt.firma || f.firma, eigene: { ...f.eigene, ...alt.eigene }, modelle: Object.fromEntries([...new Set([...Object.keys(alt.modelle || {}), ...Object.keys(f.modelle)])].map(k => [k, [...new Set([...(alt.modelle?.[k] || []), ...(f.modelle[k] || [])])]])), haendler, updated: Math.max(alt.updated, f.updated) + 1, vv: summe(alt.vv, f.vv) };
      cfg.vv[geraet] = (cfg.vv[geraet] || 0) + 1;
    }
    S.einstellungen = cfg;
  }
  for (const d of datei.projekte) {
    const h = S[d.id];
    if (!h) { S[d.id] = d; if (!d.del) r.neu.push(d.name); continue; }
    const v = vergleich(h, d);
    if (v === 'gleich') r.gleich++;
    else if (v === 'hier') { if (!(h.del && d.del)) r.hierNeuer.push(h.name || d.name); }
    else if (v === 'datei') { S[d.id] = d; if (d.del) { if (!h.del) r.geloescht.push(h.name); } else r.aktualisiert.push(d.name); }
    else if (h.del && d.del) S[d.id] = { ...h, vv: summe(h.vv, d.vv) };
    else r.beide.push(d);
  }
  // Derselbe Großhändler kann auf beiden Geräten eine andere Kennung haben.
  const mail = {}; for (const c of [f, alt]) for (const h of c?.haendler || []) mail[h.id] = h.mail.toLowerCase();
  const jetzt = cfg?.haendler || [];
  for (const p of [...Object.values(S), ...r.beide]) if (p.haendlerIds) p.haendlerIds = [...new Set(p.haendlerIds.map(id => jetzt.some(h => h.id === id) ? id : jetzt.find(h => h.mail.toLowerCase() === mail[id])?.id).filter(Boolean))];
  return r;
}
function entscheiden(S, d, dateiNehmen, geraet) {
  const h = S[d.id], n = { ...(dateiNehmen ? d : h), vv: summe(h.vv, d.vv), updated: Math.max(h.updated, d.updated) + 1 };
  n.vv[geraet] = (n.vv[geraet] || 0) + 1; S[d.id] = n;
}
const api = { lesen, einspielen, entscheiden, vergleich };
if (typeof module !== 'undefined') module.exports = api; else window.Austausch = api;
}
