// Fachlogik: Maße -> Tür und Zarge, Preise, AB-Abgleich. Alle Maße in mm.
{
const reihe = (nenn, minus, plus) => nenn.map(n => [n, n - minus, n + plus]);

// Verstellbereiche [Nennmaß, von, bis], jeweils aus Herstellerunterlagen.
const HERSTELLER = {
  'ASTRA': { minus: 5, plus: 15, quelle: '−5/+15 und Nennmaße nach deiner Angabe. GRAUTHOFF (2019/2020) nennt −5/+15 erst ab etwa 90 mm Wand, die 80er Zarge also vor der Bestellung prüfen.',
    tab: reihe([80,100,120,140,160,180,200,220,240,270,290,310,330], 5, 15) },
  'Aventüra': { minus: 5, plus: 15, quelle: '−5/+15 und Nennmaße nach deiner Angabe.',
    tab: reihe([80,100,120,140,160,180,200,220,240,270,290,310,330], 5, 15) },
  'JELD-WEN': { quelle: 'JELD-WEN Zarge VZ-6, Register G3.1, Blatt 1.20 (2018): 70 mm 0/+10, 80 mm 0/+20, ab 100 mm −7/+15. Nennmaße aus Sortiment 2020 und Handel.',
    tab: [[70,70,80],[80,80,100], ...reihe([100,125,145,165,185,205,220,240,255,270,290,310,330], 7, 15)] },
  'PRÜM': { quelle: 'PRÜM Türenhandbuch, Seite 5275: bis 100 mm +15/−5, darüber +10/−10',
    tab: [...reihe([100], 5, 15), ...reihe([125,145,165,185,205,225,245,270,290,310,330], 10, 10)] },
  'WESTAG': { quelle: 'WESTAG Register 5.3 Holzzargen, Tabelle Wanddickenverstellung',
    tab: [[65,65,75],[70,70,80],[80,80,96],[100,100,116], ...reihe([125,145,165,185,205,225,240,270,290,310,330,350,370,390,410,430,450,470,490,510,530,550,570,590], 4, 16)],
    stumpf: { 65: null, 70: null, 80: [80, 80, 90] } },
  'GARANT': { quelle: 'GARANT Türenhandbuch, Normzarge: ab 105 mm −5/+15. Für 85 mm ist kein Bereich angegeben, daher fehlt es hier.',
    tab: reihe([105,125,145,165,185,205,220,240,260,270,290,310,325,340,360,380,400], 5, 15) },
  'Mosel Türen': { quelle: 'mosel-tueren.de, Maße für Zargen: −5/+15',
    tab: reihe([80,100,120,140,160,180,200,220,240,265,280,300,330,350,370,390,410,430,450,470,490,500], 5, 15) }
};
// SIMONSWERK VARIANT. V 3400 WF ist das Zargenteil, V 0026 WF das Flügelteil (nur gefälzt, Zargenteil z. B. V 4400 WF).
const SCHLOESSER = { BB: 'Buntbart (BB)', WC: 'WC', PZ: 'Profilzylinder (PZ)' };
const BAENDER = { 2: 'zweiteilig V 3400 WF', 3: 'dreiteilig V 0026 WF' };
const BRM_B = [625,750,875,1000,1125,1250], BRM_H = [2000,2125,2250];
const GRENZEN = { b: [400,3000], h: [1500,3500], w: [40,700] };

// Liest "885", "0,885 m", "88,5 cm" oder "0.885" (Entfernungsmesser in Metern).
function mm(text) {
  const m = String(text ?? '').trim().toLowerCase().match(/^(\d+(?:[.,]\d+)?)\s*(mm|cm|m)?$/);
  if (!m) return null;
  const v = parseFloat(m[1].replace(',', '.'));
  const f = m[2] === 'm' ? 1000 : m[2] === 'cm' ? 10 : m[2] === 'mm' ? 1 : v < 10 ? 1000 : 1;
  return Math.round(v * f);
}
const gueltig = (art, v) => v != null && v >= GRENZEN[art][0] && v <= GRENZEN[art][1];

// Bis zu diesem Übermaß über dem Baurichtmaß deckt die Bekleidung sicher, darüber warnt die App (Praxiswerte, nicht DIN 18100).
const UEBERMASS = { b: { norm: 34, max: 45 }, h: { norm: 20, max: 30 } };
// Die engste Stelle entscheidet, ob die Tür passt, die weiteste, ob die Bekleidung deckt.
function groesse(min, max, liste, grenze) {
  const brm = liste.find(n => min >= n && min <= n + grenze.max);
  if (brm) return { brm, stufe: max <= brm + grenze.norm ? 'ok' : 'pruefen' };
  const kleiner = liste.filter(n => n <= min).pop();
  return { brm: null, stufe: 'sonder', kleiner, rest: kleiner ? min - kleiner - 10 : null };
}

// Ist die Wand dünner als der Verstellbereich, lässt sich die Bekleidung bis KUERZEN mm schmaler schneiden.
// Bleiben bis zum oberen Ende nur noch KNAPP mm, greift die Bekleidung kaum noch.
const KUERZEN = 5, KNAPP = 2;
function zargeAn(nenn, von, bis, min, max) {
  const kuerzen = Math.max(0, von - min), greift = bis - max;
  if (greift < 0 || kuerzen > KUERZEN || (kuerzen && greift <= KNAPP)) return null;
  return { nenn, von, bis, kuerzen, greift, knapp: greift <= KNAPP };
}
// Reihenfolge: passt ohne Weiteres, dann Kürzen, zuletzt knapper Halt.
function zargen(name, falz, min, max, eigene = {}) {
  const h = eigene[name] || HERSTELLER[name];
  if (!h) return [];
  const rang = z => z.knapp ? 2 : z.kuerzen ? 1 : 0;
  return h.tab
    .map(z => falz === 'S' && h.stumpf && z[0] in h.stumpf ? h.stumpf[z[0]] : z)
    .map(z => z && zargeAn(...z, min, max)).filter(Boolean)
    .sort((a, b) => rang(a) - rang(b) || a.kuerzen - b.kuerzen || b.greift - a.greift);
}
const zargeHinweis = z => z.kuerzen ? `Die Wand ist dünner als der Verstellbereich. Bekleidung um ${z.kuerzen} mm kürzen.`
  : z.knapp ? (z.greift ? `Die Bekleidung greift nur noch ${z.greift} mm, dann ist der Verstellbereich zu Ende.` : 'Der Verstellbereich ist genau ausgereizt, die Bekleidung greift nicht weiter.') : '';

// Aufbau, der bis zum fertigen Fußboden noch fehlt. Mehr als 300 mm ist fast sicher ein Eingabefehler.
const bodenArt = p => p.bodenArt || (p.boden === 0 ? 'F' : p.boden > 0 ? 'N' : '');
const bodenOk = v => v >= 0 && v <= 300;

function auswerten(p, eigene = {}) {
  const r = { fehlt: [], hinweise: [], tuer: null, zarge: null, stufe: 'offen' };
  const werte = a => p[a].filter(v => gueltig(a, v));
  const namen = { b: 'Breite', h: 'Höhe', w: 'Wandstärke' };
  for (const a of ['b','h','w']) {
    if (p[a].some(v => v != null && !gueltig(a, v))) r.fehlt.push(`${namen[a]} unplausibel (möglich sind ${GRENZEN[a][0]} bis ${GRENZEN[a][1]} mm)`);
    else if (werte(a).length < p[a].length) r.fehlt.push(namen[a] + ' (' + (p[a].length - werte(a).length) + ' Maß offen)');
  }
  if (!bodenArt(p)) r.fehlt.push('Fußboden: fertig oder kommt noch?');
  else if (p.boden == null) r.fehlt.push('Dicke von Estrich und Belag');
  else if (!bodenOk(p.boden)) r.fehlt.push(`Fußboden: ${p.boden} mm Estrich und Belag kann nicht stimmen`);
  if (!p.din) r.fehlt.push('Drehrichtung');
  if (!p.herst) r.fehlt.push('Hersteller');
  if (!BAENDER[p.band]) r.fehlt.push('Bänder');
  if (!SCHLOESSER[p.schloss]) r.fehlt.push('Schloss');
  if (p.drk !== 'J' && p.drk !== 'N') r.fehlt.push('Drücker');
  if (r.fehlt.length) return r;

  const B = Math.min(...p.b), H = Math.min(...p.h) - p.boden, wMin = Math.min(...p.w), wMax = Math.max(...p.w);
  Object.assign(r, { B, H, wMin, wMax });
  const Bmax = Math.max(...p.b), Hmax = Math.max(...p.h) - p.boden;
  const gb = groesse(B, Bmax, BRM_B, UEBERMASS.b), gh = groesse(H, Hmax, BRM_H, UEBERMASS.h);
  const ab = p.falz === 'S' ? [41, 28] : [15, 15];
  let stufe = 'ok';
  const schlechter = s => { if (s === 'sonder' || (s === 'pruefen' && stufe === 'ok')) stufe = s; };

  if (gb.brm && gh.brm) r.tuer = { br: gb.brm - ab[0], ho: gh.brm - ab[1], oeffnung: [gb.brm + 10, gh.brm + 5] };
  for (const [g, ist, max, art, soll] of [[gb, B, Bmax, 'Breite', 10], [gh, H, Hmax, 'Höhe', 5]]) {
    schlechter(g.stufe);
    if (g.stufe === 'pruefen') r.hinweise.push(`${art} ${max} mm liegt ${max - g.brm - soll} mm über dem Normmaß ${g.brm + soll} mm. Prüfe, ob die Bekleidung noch deckt.`);
    if (g.stufe === 'sonder') r.hinweise.push(`${art} ${ist} mm passt zu keinem Normmaß.` + (g.kleiner ? ` Entweder Sondermaß, oder Öffnung um etwa ${Math.max(1, art === 'Höhe' ? g.rest + 5 : g.rest)} mm verkleinern.` : ' Öffnung vergrößern oder Sondermaß.'));
  }
  if (Math.max(...p.b) - B > 10) r.hinweise.push(`Die Breite schwankt um ${Math.max(...p.b) - B} mm. Laibung ist nicht lotrecht.`);
  if (Math.abs(p.h[0] - p.h[1]) > 10) r.hinweise.push(`Die Höhe schwankt um ${Math.abs(p.h[0] - p.h[1])} mm. Sturz oder Boden ist nicht waagerecht.`);
  if (p.band === '3' && p.falz === 'S') r.hinweise.push('Das Band V 0026 WF ist laut SIMONSWERK nur für gefälzte Türen. Bei stumpfen Türen bitte beim Großhändler klären.');
  if (stufe === 'ok' && r.hinweise.length) stufe = 'pruefen';

  const zs = zargen(p.herst, p.falz, wMin, wMax, eigene);
  // Der Mensch darf eine andere passende Zarge wählen, sonst gilt der Vorschlag.
  const z = zs.find(x => x.nenn === p.sws) || zs[0];
  r.alternativen = zs.filter(x => x !== z);
  if (z) {
    r.zarge = z;
    if (z.knapp) schlechter('pruefen');
    if (zargeHinweis(z)) r.hinweise.push(zargeHinweis(z));
  } else {
    schlechter('sonder');
    const h = eigene[p.herst] || HERSTELLER[p.herst];
    r.hinweise.push(`Für ${wMin === wMax ? wMin : wMin + ' bis ' + wMax} mm Wandstärke steht bei ${p.herst} keine passende Zarge in der Tabelle.` + (h?.teil && h.plus && wMax - h.plus <= wMin + h.minus ? ` Die Tabelle ist noch unvollständig. Bei −${h.minus}/+${h.plus} passt ein Nennmaß von ${wMax - h.plus} bis ${wMin + h.minus} mm. Trage es unten bei „Maße selbst festlegen“ ein.` : wMax - wMin > 15 ? ' Die Wand ist zu ungleichmäßig.' : ''));
  }
  // Eigene Festlegung, wenn die Norm nicht greift.
  if (!r.tuer && p.sbr && p.sho) r.tuer = { br: p.sbr, ho: p.sho, sonder: true };
  if (!r.zarge && p.sws) {
    r.zarge = { nenn: p.sws, sonder: true };
    const h = eigene[p.herst] || HERSTELLER[p.herst];
    if (h?.plus) {
      const von = p.sws - h.minus, bis = p.sws + h.plus, z = zargeAn(p.sws, von, bis, wMin, wMax);
      if (!z) { r.zarge = null; r.hinweise.push(`${p.sws} mm passt nicht: Die Zarge reicht nur von ${von} bis ${bis} mm.`); }
      else { Object.assign(r.zarge, z); r.hinweise = r.hinweise.filter(t => !t.includes('Wandstärke steht bei')); if (zargeHinweis(z)) r.hinweise.push(zargeHinweis(z)); r.hinweise.push('Das Nennmaß hast du selbst festgelegt. Prüfe, ob es lieferbar ist.'); }
    }
  }
  r.stufe = stufe === 'sonder' && r.tuer && r.zarge ? 'pruefen' : stufe;
  r.bestellbar = !!(r.tuer && r.zarge);
  return r;
}

const cent = v => Math.round((v + Number.EPSILON) * 100) / 100;
function preis(proj) {
  const zeilen = proj.pos.map(p => {
    const voll = p.ekT != null && p.ekZ != null && p.mont != null && (p.drk !== 'J' || p.ekD != null);
    const ek = (p.ekT || 0) + (p.ekZ || 0) + (p.drk === 'J' ? p.ekD || 0 : 0), vk = cent(ek * (1 + (proj.aufschlag || 0) / 100) + (p.mont || 0));
    return { id: p.id, voll, ek, vk, summe: cent(vk * p.menge), ekSumme: cent(ek * p.menge) };
  });
  const netto = cent(zeilen.reduce((s, z) => s + z.summe, 0)), ek = cent(zeilen.reduce((s, z) => s + z.ekSumme, 0));
  const material = cent(ek * (proj.aufschlag || 0) / 100), mwst = cent(netto * (proj.mwst || 0) / 100);
  return { zeilen, netto, ek, material, mwst, brutto: cent(netto + mwst), voll: zeilen.length > 0 && zeilen.every(z => z.voll) };
}

const gleich = (a, b) => String(a).trim().toLowerCase().replace(/\s+/g, ' ') === String(b).trim().toLowerCase().replace(/\s+/g, ' ');
// Soll wird immer frisch aus dem Aufmaß berechnet, nie aus der Anfrage.
function abgleich(p, eigene) {
  const r = auswerten(p, eigene), a = p.ab || {};
  const soll = { menge: p.menge, herst: p.herst, modell: p.modell || '', br: r.tuer?.br, ho: r.tuer?.ho, din: p.din, falz: p.falz, band: p.band, ws: r.zarge?.nenn, schloss: p.schloss };
  const felder = Object.keys(soll).map(k => {
    const ist = a[k], leer = ist == null || ist === '';
    return { k, soll: soll[k], ist, status: soll[k] == null || soll[k] === '' ? 'ohneSoll' : leer ? 'offen' : gleich(ist, soll[k]) ? 'ok' : 'falsch' };
  });
  return { felder, ok: r.bestellbar && felder.every(f => f.status === 'ok') };
}
const signatur = (proj, eigene) => JSON.stringify([proj.abAnzahl, proj.abDrkAnzahl, proj.drkMehr, drkAbgleich(proj).zeilen.map(z => [z.k, z.menge, z.ist, z.istModell]), proj.pos.map(p => [p.id, abgleich(p, eigene).felder.map(f => [f.soll, f.ist])])]);
// Drückergarnituren stehen in der Bestätigung als eigene Positionen über alle Türen hinweg,
// deshalb werden sie je Ausführung und Modell für das ganze Projekt verglichen.
const drkSchluessel = p => p.schloss + '|' + (p.drkModell || '').trim().toLowerCase();
function drkSoll(pos) {
  const l = [];
  for (const p of pos) if (p.drk === 'J') {
    const k = drkSchluessel(p), z = l.find(x => x.k === k);
    if (z) z.menge += p.menge; else l.push({ k, art: p.schloss, modell: (p.drkModell || '').trim(), menge: p.menge });
  }
  return l;
}
function drkAbgleich(proj) {
  const zeilen = drkSoll(proj.pos).map(z => {
    const a = proj.abDrk?.[z.k] || {};
    return { ...z, ist: a.menge, istModell: a.modell, text: a.text, status: a.menge == null ? 'offen' : a.menge < z.menge ? 'falsch' : 'ok',
      modellStatus: !z.modell ? 'ohneSoll' : !a.modell ? 'offen' : gleich(a.modell, z.modell) ? 'ok' : 'falsch' };
  });
  const soll = zeilen.reduce((s, z) => s + z.menge, 0), ist = proj.abDrkAnzahl ?? null, mehr = ist == null ? 0 : ist - soll;
  const status = ist == null ? 'offen' : mehr === 0 || (mehr > 0 && proj.drkMehr === mehr) ? 'ok' : 'falsch';
  return { zeilen, soll, ist, mehr, status, ok: status === 'ok' && zeilen.every(z => z.status === 'ok' && z.modellStatus === 'ok') };
}
const stueck = proj => proj.pos.reduce((s, p) => s + p.menge, 0);
function freigabeMoeglich(proj, eigene) {
  return proj.pos.length > 0 && proj.abAnzahl === stueck(proj) && proj.pos.every(p => abgleich(p, eigene).ok) && drkAbgleich(proj).ok;
}

// Je Zeile "125 121 141" (von, bis) oder "125 -5 +15" (Verstellbereich)
function tabelleLesen(text) {
  const tab = [], fehler = [];
  text.split('\n').forEach((z, i) => {
    if (!z.trim()) return;
    const v = z.match(/^\s*(\d+)\D*?[\s,;]*[-−–]\s*(\d+)[\s,;/]*\+\s*(\d+)\s*$/);
    const n = v ? [+v[1], v[1] - v[2], +v[1] + +v[3]] : (z.match(/\d+/g) || []).map(Number);
    if (n.length === 3 && n[1] <= n[0] && n[2] >= n[0]) tab.push(n); else fehler.push(i + 1);
  });
  return { tab, fehler };
}
// Der Hersteller hieß früher "JELD-WEN VZ-6". Gespeicherte Türen, Tabellen und Freigaben ziehen mit um.
function umziehen(d) {
  const alt = 'JELD-WEN VZ-6', neu = 'JELD-WEN';
  for (const p of Array.isArray(d?.pos) ? d.pos : []) { if (p?.herst === alt) p.herst = neu; if (p?.ab?.herst === alt) p.ab.herst = neu; }
  if (typeof d?.frei?.sig === 'string') d.frei.sig = d.frei.sig.replaceAll(alt, neu);
  if (d?.eigene?.[alt]) { d.eigene[neu] ||= d.eigene[alt]; delete d.eigene[alt]; }
  return d;
}
const api = { umziehen, bodenArt, bodenOk, HERSTELLER, BAENDER, SCHLOESSER, mm, gueltig, zargen, auswerten, preis, abgleich, drkSoll, drkAbgleich, stueck, signatur, freigabeMoeglich, tabelleLesen };
if (typeof module !== 'undefined') module.exports = api; else window.Logik = api;
}
