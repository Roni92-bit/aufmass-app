{
const L = window.Logik, app = document.getElementById('app'), $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const euro = v => v.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
const datum = t => new Date(t).toLocaleDateString('de-DE');
const neuId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const DIN = { L: 'DIN links', R: 'DIN rechts' }, FALZ = { G: 'gefälzt', S: 'stumpf' }, BAND = L.BAENDER, SCHLOSS = L.SCHLOESSER;
const VERSION = 19; // gleich in sw.js
const STUFE = { ok: 'Passt', pruefen: 'Bitte prüfen', sonder: 'Kein Normmaß', offen: 'Unvollständig' };

// ---- Speicher: sofort auf dem Gerät, danach im Konto ----
let cfgGeladen = false;
let S = {}, db = null, basis = null, syncStand = 'lokal';
// Holt Projekte, die ein anderer Tab inzwischen gespeichert hat. Ohne das würde ein alter Tab sie beim Speichern überschreiben.
function einlesen() {
  let roh; try { roh = localStorage.getItem('aufmass1'); } catch { return false; }
  if (!roh) return false;
  let neu = false;
  try {
    for (const [id, d] of Object.entries(JSON.parse(roh))) if (d && (!S[id] || (d.updated || 0) > (S[id].updated || 0))) { S[id] = L.umziehen(d); neu = true; }
  } catch { try { localStorage.setItem('aufmass1-unlesbar', roh); } catch {} } // nicht verlieren, falls der Text beschädigt ist
  return neu;
}
einlesen(); cfgGeladen = !!S.einstellungen?.updated;
let GERAET = 'g' + Math.random().toString(36).slice(2, 10);
try { GERAET = localStorage.getItem('aufmassGeraet') || GERAET; localStorage.setItem('aufmassGeraet', GERAET); } catch {}
const status = t => { $('speicher').textContent = t; };
let lokalOk = true;
function lokal() { einlesen(); try { localStorage.setItem('aufmass1', JSON.stringify(S)); lokalOk = true; } catch { lokalOk = false; } }
// Die Datenbank nimmt keine Listen in Listen, daher gehen die eigenen Tabellen als Text hinein.
const hin = d => { const k = JSON.parse(JSON.stringify(d)); if (k.eigene) k.eigene = JSON.stringify(k.eigene); return k; };
const her = d => { const k = JSON.parse(JSON.stringify(d)); if (typeof k.eigene === 'string') k.eigene = JSON.parse(k.eigene); return L.umziehen(k); };
const wartend = new Map(); let laeuft = false;
function sichern(d) {
  d.updated = Math.max(Date.now(), (d.updated || 0) + 1); d.vv = { ...d.vv, [GERAET]: (d.vv?.[GERAET] || 0) + 1 }; S[d.id] = d; lokal();
  if (!db) return status(lokalOk ? 'Auf diesem Gerät gespeichert' : 'Nicht gespeichert');
  status('Speichert …'); wartend.set(d.id, 1); clearTimeout(sichern.t); sichern.t = setTimeout(schreiben, 700);
}
async function schreiben() {
  if (laeuft || !db) return; laeuft = true;
  try {
    while (wartend.size) { const id = wartend.keys().next().value; wartend.delete(id);
      try { await db.doc(basis + '/' + id).set(hin(S[id])); } catch (e) { wartend.set(id, 1); throw e; } }
    status('Gespeichert');
  } catch { status('Nur auf diesem Gerät gespeichert'); clearTimeout(sichern.t); sichern.t = setTimeout(schreiben, 30000); }
  laeuft = false;
}
async function abholen() {
  if (!db) return;
  try {
    const snap = await db.collection(basis).get(); let neu = false; const fern = {};
    for (const s of snap.docs) { const d = her(s.data()); fern[s.id] = d.updated;
      if (s.id === 'einstellungen' && !cfgGeladen && S[s.id]?.updated) { // vor dem ersten Abgleich eingetragen: zusammenführen
        const n = S[s.id]; S[s.id] = { ...d, firma: n.firma || d.firma, eigene: { ...d.eigene, ...n.eigene }, haendler: [...(d.haendler || []), ...(n.haendler || [])], updated: Math.max(n.updated, d.updated) + 1 }; cfgGeladen = neu = true; continue; }
      if (!S[s.id] || d.updated > S[s.id].updated) {
        if (s.id === route().proj && app.contains(document.activeElement)) continue;
        S[s.id] = d; neu = true; } }
    if (!snap.metadata?.fromCache) for (const id in S) if (!(fern[id] >= S[id].updated)) wartend.set(id, 1);
    cfgGeladen = true;
    if (neu) { lokal(); if (!app.contains(document.activeElement)) zeigen(); }
    wartend.size ? schreiben() : status('Gespeichert');
  } catch { status('Nur auf diesem Gerät gespeichert'); }
}
async function konto() {
  if (!window.claude?.use) return status('Speichert auf diesem Gerät');
  const [d, u] = await Promise.all([claude.use('db'), claude.use('user')]);
  const id = u && await u.id();
  if (!d || !id) return status('Speichert auf diesem Gerät');
  db = d; basis = 'data/users/' + id; await abholen();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) abholen(); });

// ---- Daten ----
const cfg = () => { const c = S.einstellungen ||= { id: 'einstellungen', updated: 0, eigene: {}, firma: '', haendler: [] }; c.haendler ||= []; return c; };
const gewaehlt = p => cfg().haendler.filter(h => (p.haendlerIds || []).includes(h.id));
const mailOk = m => /^[^\s@<>,;?&]+@[^\s@<>,;?&]+\.[^\s@<>,;?&]+$/.test(m);
const projekte = () => Object.values(S).filter(p => p.pos && !p.del).sort((a, b) => b.updated - a.updated);
const neuPos = v => ({ id: neuId(), raum: '', b: [null, null, null], h: [null, null], w: [null, null, null], bodenArt: v ? L.bodenArt(v) : '', boden: v && L.bodenArt(v) === 'F' ? 0 : null, din: '', falz: v?.falz || 'G', band: v?.band || '', schloss: v?.schloss || '', drk: v?.drk || '', drkModell: v?.drkModell || '', ekD: null, herst: v?.herst || '', modell: v?.modell || '', menge: 1, ekT: null, ekZ: null, mont: v?.mont ?? null, sbr: null, sho: null, sws: null, ab: {} });
// Das WC-Schloss gilt meist nur für einen Raum, darum übernimmt die nächste Tür das letzte andere Schloss.
const schlossVor = l => l.findLast(x => x.schloss && x.schloss !== 'WC')?.schloss || '';
const neuProj = () => ({ id: 'p' + neuId(), updated: 0, name: '', kunde: '', adresse: '', haendlerIds: [], aufschlag: 25, mwst: 19, frei: null, abAnzahl: null, pos: [] });
const werte = p => L.auswerten(p, cfg().eigene);
function route() { const [proj, tab, pos] = location.hash.slice(1).split('-'); return { proj, tab, pos }; }
const P = () => S[route().proj], posVon = id => P().pos.find(p => p.id === id);
const beschreibung = (p, r = werte(p)) => r.bestellbar
  ? `Innentür ${FALZ[p.falz]}, ${DIN[p.din]}, Türblatt ${r.tuer.br} × ${r.tuer.ho} mm${r.tuer.sonder ? ' (Sondermaß)' : ''}, Zarge Wandstärke ${r.zarge.nenn} mm, ${p.herst}${p.modell ? ', ' + p.modell : ''}, Bänder ${BAND[p.band]}, Schloss ${SCHLOSS[p.schloss]}, ${p.drk === 'J' ? drkText(p) : 'ohne Drücker'}` : '';
function drkText(p) { return `Drückergarnitur ${p.drkModell ? p.drkModell.trim() + ' ' : ''}für ${SCHLOSS[p.schloss]}`; }

// ---- Bausteine ----
const feld = (id, name, pfad, v, x = '') => `<label for="${id}">${name}<input type="text" id="${id}" data-f="${pfad}" value="${esc(v)}" ${x}></label>`;
const mass = (id, name, pfad, v) => feld(id, name, pfad, v, 'class="mass" data-t="mm" inputmode="decimal" autocomplete="off"');
const geld = v => v == null ? '' : v.toFixed(2).replace('.', ',');
const wahl = (name, pfad, v, opts) => `<div class="wahl" ${opts.length === 3 ? 'data-n="3" ' : ''}role="radiogroup" aria-label="${name}">${opts.map(([k, t, bild]) => `<label>${bild || ''}<input type="radio" id="${pfad.replace(/\W/g, '')}${k}" name="${pfad}" data-f="${pfad}" value="${k}" ${v === k ? 'checked' : ''}>${t}</label>`).join('')}</div>`;
// Grundriss, Blick auf die Seite, zu der die Tür aufgeht (Bandseite unten).
const tuerBild = d => { const x = d === 'L' ? 32 : 98, z = 130 - x;
  return `<svg viewBox="0 0 130 92" aria-hidden="true"><path d="M0 8h30v14H0zM100 8h30v14h-30z" fill="var(--mauer)"/><path d="M${x} 22V88" stroke="var(--blau)" stroke-width="5"/><path d="M${x} 88A66 66 0 0 ${d === 'L' ? 0 : 1} ${z} 22" fill="none" stroke="var(--blau)" stroke-dasharray="4 4"/><circle cx="${x}" cy="22" r="5" fill="var(--rot)"/></svg>`; };

function oeffnung(p) {
  const t = (v, n) => v == null ? n : v;
  const br = [['b2', 78, 'oben'], ['b1', 165, 'Mitte'], ['b0', 262, 'unten']].map(([id, y, n]) => `<g data-ziel="${id}"><rect x="90" y="${y - 26}" width="180" height="36" fill="transparent"/><line x1="92" x2="268" y1="${y}" y2="${y}"/><text x="196" y="${y - 7}" text-anchor="middle" font-size="16">${t(p.b[+id[1]], n)}</text></g>`).join('');
  const ho = [['h0', 112, 'links'], ['h1', 248, 'rechts']].map(([id, x, n]) => `<g data-ziel="${id}"><rect x="${x - 14}" y="180" width="28" height="60" fill="transparent"/><line x1="${x}" x2="${x}" y1="42" y2="298"/><text x="${x + (id === 'h0' ? 6 : -6)}" y="216" text-anchor="${id === 'h0' ? 'start' : 'end'}" font-size="16">${t(p.h[+id[1]], n)}</text></g>`).join('');
  const wa = [['w2', 60, 'oben'], ['w1', 170, 'Mitte'], ['w0', 280, 'unten']].map(([id, y, n]) => `<g data-ziel="${id}"><rect x="290" y="${y - 24}" width="70" height="36" fill="transparent"/><line x1="302" x2="346" y1="${y}" y2="${y}"/><text x="324" y="${y - 7}" text-anchor="middle" font-size="14">${t(p.w[+id[1]], n)}</text></g>`).join('');
  return `<svg class="oeff" viewBox="0 0 360 340" role="img" aria-label="Wandöffnung mit Messpunkten"><path d="M20 10H282V300H270V40H90V300H20z" fill="var(--mauer)"/><path d="M302 10h44v290h-44z" fill="var(--mauer)"/><path d="M10 300H350" stroke="var(--ink)" stroke-width="3"/>${br}${ho}${wa}<text x="180" y="326" text-anchor="middle" font-size="14">Wandöffnung</text><text x="324" y="326" text-anchor="middle" font-size="14">Wandstärke</text></svg>`;
}

function ergebnis(p) {
  const r = werte(p);
  if (r.stufe === 'offen') return `<p class="st offen">Noch offen</p><ul>${r.fehlt.map(f => `<li>${esc(f)}</li>`).join('')}</ul>`;
  const alt = r.alternativen?.length ? `<p class="klein soft">Ginge auch, zum Wechseln antippen:</p><div class="reihe" style="margin-bottom:12px">${r.alternativen.map(z => `<button data-zarge="${z.nenn}">${z.nenn} mm (${z.von} bis ${z.bis}${z.kuerzen ? `, ${z.kuerzen} mm kürzen` : z.knapp ? `, greift nur ${z.greift} mm` : ''})</button>`).join('')}</div>` : '';
  return `<p class="st ${r.stufe}">${STUFE[r.stufe]}</p><div class="g2"><div>Türblatt<div class="z">${r.tuer ? r.tuer.br + ' × ' + r.tuer.ho : 'offen'}</div><span class="klein">${FALZ[p.falz]}, ${DIN[p.din]}</span></div><div>Zarge<div class="z">${r.zarge ? r.zarge.nenn : 'offen'}</div><span class="klein">${r.zarge?.von ? `verstellbar ${r.zarge.von} bis ${r.zarge.bis} mm` : r.zarge ? 'selbst festgelegt' : ''}</span></div></div>${alt}<p class="klein">Gerechnet mit Breite ${r.B}, Höhe ${r.H}, Wand ${r.wMin === r.wMax ? r.wMin : r.wMin + ' bis ' + r.wMax} mm.</p>${r.hinweise.length ? `<ul>${r.hinweise.map(h => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}`;
}

const haendlerForm = h => `<input type="hidden" id="gid"><div class="g2">${feld('gname', 'Name', '', h?.name)}${feld('gmail', 'E-Mail', '', h?.mail, 'inputmode="email" autocapitalize="none"')}</div><p id="gfehler" class="st falsch"></p><button data-a="gsichern">Großhändler speichern</button>`;

// ---- Ansichten ----
const kopf = (p, tab) => `<h1>${esc(p.name || 'Neues Projekt')}</h1><nav aria-label="Projekt">${[['auf', 'Aufmaß'], ['anf', 'Anfrage'], ['ang', 'Angebot'], ['ab', 'Bestellung']].map(([k, t]) => `<a href="#${p.id}-${k}" ${k === tab ? 'aria-current="page"' : ''}>${t}</a>`).join('')}</nav>`;

const ANSICHT = {
  start() {
    const l = projekte();
    return `<h1>Projekte</h1>${l.length ? `<div class="liste">${l.map(p => { const f = p.pos.filter(x => werte(x).bestellbar).length; return `<a href="#${p.id}-auf"><b>${esc(p.name || 'Ohne Namen')}</b><span class="st">${f} von ${p.pos.length} Türen fertig</span><span class="soft">${esc(p.kunde)}</span><span class="soft klein">${datum(p.updated)}</span></a>`; }).join('')}</div>` : `<div class="leer"><h2 style="margin-top:0">Noch kein Projekt</h2><p>Lege für jede Baustelle ein Projekt an und nimm darin die Türen Raum für Raum auf. Mit dem Beispiel siehst du den ganzen Ablauf sofort.</p></div>`}
    <div class="reihe" style="margin-top:20px"><button class="voll" data-a="projekt">Neues Projekt</button><button data-a="beispiel">Beispiel laden</button><a class="knopf" href="#hersteller">Großhändler, Türhersteller, Firma</a></div>${window.claude ? '' : `<h2>Handy und PC</h2><p>Sende deine Projekte als Datei, zum Beispiel per E-Mail an dich selbst, und öffne die Datei auf dem anderen Gerät in dieser App.</p><div class="reihe"><button data-a="senden">${teilbar() ? 'Projekte senden' : 'Projekte als Datei speichern'}</button><label class="knopf" for="laden" tabindex="0">Datei öffnen</label><input type="file" id="laden" accept=".txt,.json,text/plain,application/json" hidden></div><div id="bericht" aria-live="polite"></div>`}<p class="klein soft" id="version" style="margin-top:32px">Version ${VERSION}</p>${window.claude || !Geraet.protokoll() ? '' : '<p><button data-a="funk">Messgerät-Protokoll kopieren</button></p>'}`;
  },
  auf(p) {
    return kopf(p, 'auf') + `<div class="g2">${feld('pname', 'Projekt', 'name', p.name)}${feld('pkunde', 'Kunde', 'kunde', p.kunde)}</div><div style="margin-top:12px">${feld('padr', 'Adresse', 'adresse', p.adresse)}</div>
    <h2>Türen</h2>${p.pos.length ? `<div class="liste">${p.pos.map((x, i) => { const r = werte(x); return `<a href="#${p.id}-tuer-${x.id}"><b>${i + 1}. ${esc(x.raum || 'Ohne Raum')}</b><span class="st ${r.stufe}">${STUFE[r.stufe]}</span><span class="soft">${esc(beschreibung(x, r) || r.fehlt.concat(r.hinweise)[0] || '')}</span></a>`; }).join('')}</div>` : '<p class="soft">Noch keine Tür aufgenommen.</p>'}
    <div class="reihe" style="margin-top:18px"><button class="voll" data-a="tuer">Tür aufnehmen</button><button class="weg" data-a="projektweg">Projekt löschen</button></div>`;
  },
  tuer(p, x) {
    const f = 'pos.' + x.id + '.', eig = Object.keys(cfg().eigene), i = p.pos.indexOf(x);
    return `<p><a href="#${p.id}-auf" style="color:var(--blau)">${esc(p.name || 'Projekt')}</a></p><h1>Tür ${i + 1}</h1><div class="zwei"><div><div id="bild">${oeffnung(x)}</div>
    <fieldset class="block"><legend>Breite der Öffnung</legend><div class="g3">${['unten', 'Mitte', 'oben'].map((n, k) => mass('b' + k, n, f + 'b.' + k, x.b[k])).join('')}</div></fieldset>
    <fieldset class="block"><legend>Höhe der Öffnung</legend><div class="g3">${['links', 'rechts'].map((n, k) => mass('h' + k, n, f + 'h.' + k, x.h[k])).join('')}</div></fieldset>
    <fieldset class="block"><legend>Fußboden</legend>${wahl('Fußboden', f + 'bodenArt', L.bodenArt(x), [['F', 'Ist fertig'], ['N', 'Kommt noch']])}<div id="bodenfeld" style="margin-top:12px" ${L.bodenArt(x) === 'N' ? '' : 'hidden'}>${feld('boden', 'Dicke von Estrich und Belag in mm, zum Beispiel 120', f + 'boden', x.boden, 'class="mass" data-t="zahl" inputmode="numeric" autocomplete="off"')}<p class="klein soft" style="margin-top:6px">Nicht die Türhöhe. Die App zieht diese Dicke von der gemessenen Höhe ab.</p></div><p class="st falsch" id="bodenfehler" role="alert"></p></fieldset>
    <fieldset class="block"><legend>Wandstärke mit Putz und Fliesen</legend><div class="g3">${['unten', 'Mitte', 'oben'].map((n, k) => mass('w' + k, n, f + 'w.' + k, x.w[k])).join('')}</div></fieldset></div>
    <div class="kleb"><div class="erg" id="erg" aria-live="polite">${ergebnis(x)}</div>
    <fieldset class="block"><legend>Drehrichtung</legend><p class="klein soft">Stell dich auf die Seite, zu der die Tür aufgeht. Sitzen die Bänder links, ist es DIN links.</p>${wahl('Drehrichtung', f + 'din', x.din, [['L', 'DIN links', tuerBild('L')], ['R', 'DIN rechts', tuerBild('R')]])}</fieldset>
    <div class="block">${wahl('Falz', f + 'falz', x.falz, [['G', 'gefälzt'], ['S', 'stumpf']])}</div>
    <fieldset class="block"><legend>Bänder</legend>${wahl('Bänder', f + 'band', x.band, [['2', 'Zweiteilig<br>V 3400 WF'], ['3', 'Dreiteilig<br>V 0026 WF']])}</fieldset>
    <fieldset class="block"><legend>Schloss</legend>${wahl('Schloss', f + 'schloss', x.schloss, [['BB', 'Buntbart'], ['WC', 'WC'], ['PZ', 'Profil&shy;zylinder']])}</fieldset>
    <fieldset class="block"><legend>Drücker</legend>${wahl('Drücker', f + 'drk', x.drk, [['J', 'Mitbestellen'], ['N', 'Kein Drücker']])}<div id="drkfeld" style="margin-top:12px" ${x.drk === 'J' ? '' : 'hidden'}>${feld('drkmodell', 'Hersteller, Modell und Oberfläche', f + 'drkModell', x.drkModell, 'list="drkliste"')}<datalist id="drkliste">${[...new Set(projekte().flatMap(q => q.pos).map(y => (y.drkModell || '').trim()).filter(Boolean))].map(m => `<option value="${esc(m)}">`).join('')}</datalist><p class="klein soft" style="margin-top:6px">Die Garnitur wird passend zum Schloss angefragt.</p></div></fieldset>
    <div class="g2 block">${feld('raum', 'Raum', f + 'raum', x.raum)}<label for="herst">Türhersteller<select id="herst" data-f="${f}herst"><option value="">Bitte wählen</option>${[...new Set([...Object.keys(L.HERSTELLER), ...eig])].map(h => `<option ${h === x.herst ? 'selected' : ''}>${esc(h)}</option>`).join('')}</select></label>${feld('modell', 'Modell und Oberfläche', f + 'modell', x.modell)}${feld('menge', 'Stückzahl', f + 'menge', x.menge, 'data-t="menge" inputmode="numeric"')}</div>
    <p class="klein soft" id="quelle" style="margin-top:8px">${quelle(x)}</p>
    <details class="block"><summary>Maße selbst festlegen, wenn keine Normgröße passt</summary><div class="g3" style="margin-top:8px">${mass('sbr', 'Türblatt Breite', f + 'sbr', x.sbr)}${mass('sho', 'Türblatt Höhe', f + 'sho', x.sho)}${feld('sws', 'Zarge Wandstärke', f + 'sws', x.sws, 'class="mass" data-t="mm" inputmode="decimal"')}</div></details></div></div>
    <div class="reihe" style="margin-top:28px"><button class="voll" data-a="tuer">Nächste Tür</button><a class="knopf" href="#${p.id}-auf">Zur Übersicht</a><button class="weg" data-a="tuerweg">Tür löschen</button></div>`;
  },
  anf(p) {
    const offen = p.pos.filter(x => !werte(x).bestellbar).length;
    return kopf(p, 'anf') + `<h2 style="margin-top:0">An wen geht die Anfrage?</h2>${cfg().haendler.length ? `<p class="soft">Wähle einen oder mehrere Großhändler. Jeder bekommt seine eigene E-Mail und sieht die anderen nicht.</p>${cfg().haendler.map(h => `<div class="haendler"><label for="hw${esc(h.id)}"><input type="checkbox" id="hw${esc(h.id)}" data-h="${esc(h.id)}" ${(p.haendlerIds || []).includes(h.id) ? 'checked' : ''}><span><b>${esc(h.name)}</b><br><span class="soft klein">${esc(h.mail)}</span></span></label><a class="knopf" data-mail="${esc(h.id)}">E-Mail öffnen</a></div>`).join('')}` : '<p class="soft">Noch kein Großhändler hinterlegt.</p>'}
    <details class="block" ${cfg().haendler.length ? '' : 'open'}><summary>Großhändler hinzufügen</summary>${haendlerForm(cfg().haendler.length ? null : { name: p.haendler, mail: p.mail })}</details>
    ${offen ? `<p class="st offen" style="margin-top:16px">${offen} ${offen === 1 ? 'Tür ist' : 'Türen sind'} noch nicht bestellbar und ${offen === 1 ? 'fehlt' : 'fehlen'} in der Anfrage.</p>` : ''}
    <label for="anftext" style="margin-top:16px">Anfragetext<textarea id="anftext" rows="16" readonly>${esc(anfrage(p))}</textarea></label>
    <div class="reihe" style="margin-top:14px"><button class="voll" data-kopie="anftext">Text kopieren</button></div><p class="klein soft" style="margin-top:8px">„E-Mail öffnen“ legt die Anfrage fertig in dein Mailprogramm. Abschicken tust du sie dort selbst.</p>`;
  },
  ang(p) {
    return kopf(p, 'ang') + `<p>Trage die Einkaufspreise netto je Stück aus dem Angebot des Großhändlers ein. Der Aufschlag gilt für Tür, Zarge und Drücker, die Montage kommt unverändert dazu.</p><div class="g4">${feld('auf', 'Aufschlag in %', 'aufschlag', String(p.aufschlag).replace('.', ','), 'data-t="dez" inputmode="decimal"')}${feld('mwst', 'MwSt. in %', 'mwst', String(p.mwst).replace('.', ','), 'data-t="dez" inputmode="decimal"')}</div>
    ${p.pos.map((x, i) => `<div class="pos"><b>${i + 1}. ${esc(x.raum || 'Ohne Raum')}</b> <span class="soft">${x.menge} Stück</span><p class="klein soft">${esc(beschreibung(x) || 'Aufmaß unvollständig')}</p><div class="g4">${feld('t' + x.id, 'EK Tür', `pos.${x.id}.ekT`, geld(x.ekT), 'data-t="geld" inputmode="decimal"')}${feld('z' + x.id, 'EK Zarge', `pos.${x.id}.ekZ`, geld(x.ekZ), 'data-t="geld" inputmode="decimal"')}${x.drk === 'J' ? feld('d' + x.id, 'EK Drücker', `pos.${x.id}.ekD`, geld(x.ekD), 'data-t="geld" inputmode="decimal"') : ''}${feld('m' + x.id, 'Montage', `pos.${x.id}.mont`, geld(x.mont), 'data-t="geld" inputmode="decimal"')}<div><span class="lab">Verkauf je Stück</span><b id="v${x.id}" style="font-size:20px"></b></div></div></div>`).join('')}
    <h2>Summe</h2><div class="sum" id="summe"></div>
    <h2>Angebot an den Kunden</h2><label for="angtext">Ohne Einkaufspreise und Aufschlag<textarea id="angtext" rows="18" readonly></textarea></label><div class="reihe" style="margin-top:14px"><button class="voll" id="angkopie" data-kopie="angtext">Text kopieren</button></div>
    <h2>Nach Lexware übertragen</h2><p>Kopiere jede Position Feld für Feld in dein Angebot in Lexware. Der Preis ist netto je Stück, mit Montage und Aufschlag.</p><div id="lex"></div>`;
  },
  ab(p) {
    const f = [['menge', 'Stückzahl', 'zahl'], ['herst', 'Türhersteller'], ['modell', 'Modell'], ['br', 'Türblatt Breite', 'zahl'], ['ho', 'Türblatt Höhe', 'zahl'], ['ws', 'Zarge Wandstärke', 'zahl']];
    return kopf(p, 'ab') + `<h2 style="margin-top:0">Auftragsbestätigung prüfen</h2>${window.claude ? '<p>Trage ein, was in der Auftragsbestätigung steht. Die App vergleicht jeden Wert mit dem Aufmaß. Freigeben kannst du erst, wenn alles übereinstimmt.</p>' : `<p>Lade die Auftragsbestätigung als PDF. Die App liest sie auf diesem Gerät aus und vergleicht sie mit dem Aufmaß. Was sie nicht sicher lesen kann, trägst du selbst ein.</p><div class="reihe"><label class="knopf voll" for="abpdf" tabindex="0">PDF laden</label><input type="file" id="abpdf" accept=".pdf,application/pdf" hidden></div><div id="abbericht" style="margin:16px 0">${abBericht(p)}</div>`}<div style="max-width:300px">${feld('abn', 'Türen in der Bestätigung, Stück insgesamt', 'abAnzahl', p.abAnzahl, 'data-t="zahl" inputmode="numeric"')}</div><p id="abnst" class="klein"></p>
    ${p.pos.map((x, i) => `<div class="pos ab"><h2 style="margin-top:0">${i + 1}. ${esc(x.raum || 'Ohne Raum')}</h2><div class="g4">${f.map(([k, n, t]) => `<div>${feld('ab' + k + x.id, n, `pos.${x.id}.ab.${k}`, x.ab?.[k], t ? `data-t="${t}" inputmode="numeric"` : '')}<div class="soll" id="s${k}${x.id}"></div></div>`).join('')}${[['din', 'Drehrichtung', DIN], ['falz', 'Falz', FALZ], ['band', 'Bänder', BAND], ['schloss', 'Schloss', SCHLOSS]].map(([k, n, o]) => `<div><label for="ab${k}${x.id}">${n}<select id="ab${k}${x.id}" data-f="pos.${x.id}.ab.${k}"><option value="">Bitte wählen</option>${Object.entries(o).map(([w, t]) => `<option value="${w}" ${x.ab?.[k] === w ? 'selected' : ''}>${t}</option>`).join('')}</select></label><div class="soll" id="s${k}${x.id}"></div></div>`).join('')}</div>${x.abz && x.abm && x.modell && !x.ab?.modell ? `<div class="modellfrage"><p>Dein Modell: <b>${esc(x.modell)}</b><br>In der Bestätigung: <b>${esc(x.abm)}</b></p><button data-modell="${x.id}">Ist dasselbe Modell</button></div>` : ''}${x.abz ? `<details style="margin-top:10px"><summary>Zeilen aus dem PDF</summary><p style="white-space:pre-wrap" class="klein">${esc(x.abz)}</p></details>` : ''}</div>`).join('')}
    ${drkPruefung(p)}
    <p class="klein soft" style="margin-top:14px">Nicht verglichen werden Preise, Lichtausschnitt und Liefertermin.</p><div class="erg" style="margin-top:14px" id="frei" aria-live="polite"></div>`;
  },
  hersteller() {
    const e = cfg().eigene;
    return `<p><a href="#start" style="color:var(--blau)">Projekte</a></p><h1>Großhändler, Türhersteller, Firma</h1><label for="firma">Deine Firma für Anfrage und Angebot<textarea id="firma" rows="4" data-cfg="firma">${esc(cfg().firma)}</textarea></label>
    <h2>Großhändler</h2><div class="zwei"><div>${haendlerForm()}</div><div>${cfg().haendler.length ? cfg().haendler.map(h => `<div class="pos"><b>${esc(h.name)}</b><p class="klein soft">${esc(h.mail)}</p><div class="reihe"><button data-gedit="${esc(h.id)}">Ändern</button><button class="weg" data-gweg="${esc(h.id)}">Löschen</button></div></div>`).join('') : '<p class="soft">Noch kein Großhändler hinterlegt.</p>'}</div></div>
    <h2>Türhersteller hinzufügen oder ändern</h2><div class="zwei"><div>${feld('hname', 'Name', '', '')}<label for="htab" style="margin-top:12px">Je Zeile ein Nennmaß mit Verstellbereich<textarea id="htab" rows="7" placeholder="100 -5 +15&#10;120 -5 +15"></textarea></label><p id="hfehler" class="st falsch"></p><button class="voll" data-a="hsichern">Türhersteller speichern</button></div><div>${Object.keys(e).length ? Object.entries(e).map(([n, h]) => `<div class="pos"><b>${esc(n)}</b><p class="klein soft">${h.tab.map(z => `${z[0]} (${z[1]} bis ${z[2]})`).join(', ')}</p><div class="reihe"><button data-hedit="${esc(n)}">Ändern</button><button class="weg" data-hweg="${esc(n)}">Löschen</button></div></div>`).join('') : '<p class="soft">Noch keine eigenen Türhersteller.</p>'}</div></div>
    <h2>Hinterlegte Verstellbereiche</h2>${Object.entries(L.HERSTELLER).map(([n, h]) => `<details class="pos"><summary><b>${n}</b>${h.teil ? ' <span class="offen">unvollständig</span>' : ''}</summary><p class="klein soft">${h.quelle}</p><p>${h.tab.map(z => `${z[0]} (${z[1]} bis ${z[2]})`).join(', ') || 'Noch keine Nennmaße.'}</p>${e[n] ? '<p class="offen">Es gilt deine eigene Tabelle oben.</p>' : ''}<button data-hedit="${n}">Übernehmen und ändern</button></details>`).join('')}`;
  }
};
const quelle = x => { return cfg().eigene[x.herst] ? 'Von dir hinterlegte Tabelle.' : L.HERSTELLER[x.herst] ? 'Quelle: ' + L.HERSTELLER[x.herst].quelle : ''; };

// ---- Auftragsbestätigung aus PDF ----
function drkPruefung(p) {
  const d = L.drkAbgleich(p);
  return `<div class="pos ab"><h2 style="margin-top:0">Drücker</h2><div style="max-width:300px">${feld('abdn', 'Drückergarnituren in der Bestätigung, Stück insgesamt', 'abDrkAnzahl', p.abDrkAnzahl, 'data-t="zahl" inputmode="numeric"')}</div><div class="soll" id="sdrk"></div><div id="drkmehr"></div>${d.zeilen.map((z, i) => `<h3>${esc(SCHLOSS[z.art] || 'Schloss fehlt')}, ${z.menge} Stück</h3><div class="g2"><div>${feld('dm' + i, 'Stückzahl', '', z.ist, `data-drk="${i}" data-k="menge" data-t="zahl" inputmode="numeric"`)}<div class="soll" id="sdm${i}"></div></div><div>${feld('dt' + i, 'Modell', '', z.istModell, `data-drk="${i}" data-k="modell"`)}<div class="soll" id="sdt${i}"></div></div></div>${z.modell && z.text && !z.istModell ? `<div class="modellfrage"><p>Dein Drücker: <b>${esc(z.modell)}</b><br>In der Bestätigung: <b>${esc(z.text)}</b></p><button data-drkmodell="${i}">Ist dasselbe Modell</button></div>` : ''}`).join('')}</div>`;
}
// Stückzahlen statt Positionen, denn eine Position kann mehrere Türen enthalten.
function gelesen(eintraege) {
  const von = (...arten) => eintraege.filter(e => arten.includes(e.art)), n = l => l.reduce((s, e) => s + (e.menge || 0), 0), ein = (z, e, m) => `${z} ${z === 1 ? e : m}`;
  const ohne = von('tuer', 'zarge', 'element', 'druecker').filter(e => e.menge == null).length;
  return `${ein(n(von('tuer', 'element')), 'Tür', 'Türen')}, ${ein(n(von('zarge', 'element')), 'Zarge', 'Zargen')} und ${ein(n(von('druecker')), 'Drückergarnitur', 'Drückergarnituren')} gelesen${ohne ? `. Bei ${ein(ohne, 'Position', 'Positionen')} ist die Stückzahl nicht lesbar` : ''}`;
}
function abBericht(p) {
  const a = p.abPdf; if (!a) return '';
  const n = p.pos.filter(x => (x.abf || []).length), t = (l, u) => l.length ? `<p class="st falsch">${u}</p>${l.map(z => `<p class="klein" style="white-space:pre-wrap">${esc(z)}</p>`).join('')}` : '';
  return `<div class="erg"><p><b>${esc(a.name)}</b>, ${esc(a.gelesen || 'gelesen')}</p>${a.lieferschein ? '<p class="st falsch">Das ist ein Lieferschein. Die Ware ist also schon bestellt. Vergleiche sie vor dem Einladen mit dem Aufmaß.</p>' : ''}${(a.wider || []).map(w => `<p class="st falsch">Widerspruch in der Bestätigung: ${esc(w)}</p>`).join('')}${n.map(x => `<p class="st falsch">${esc(x.raum || 'Tür ' + (p.pos.indexOf(x) + 1))}: ${esc(x.abf.join(' und '))} nicht in der Bestätigung gefunden</p>`).join('')}${t(a.uebrig, 'Steht in der Bestätigung, aber nicht im Aufmaß:')}${a.sonst.length ? `<details><summary>${a.sonst.length} weitere ${a.sonst.length === 1 ? 'Position' : 'Positionen'}, nicht geprüft</summary>${a.sonst.map(z => `<p class="klein" style="white-space:pre-wrap">${esc(z)}</p>`).join('')}</details>` : ''}</div>`;
}
async function abLaden(datei) {
  const id = route().proj, fehler = t => { const b = $('abbericht'); if (b) b.innerHTML = `<p class="st falsch">${t}</p>${S[id].abPdf ? '<p>Unten stehen noch die Werte aus der vorigen Bestätigung.</p>' : ''}`; };
  $('abbericht').innerHTML = '<p class="soft">Das PDF wird gelesen …</p>';
  let seiten; try { seiten = await window.AB.pdfSeiten(datei); } catch (e) { return fehler(e?.name === 'PasswordException' ? 'Dieses PDF ist mit einem Passwort geschützt.' : 'Dieses PDF lässt sich nicht öffnen. Trage die Werte bitte von Hand ein.'); }
  const p = S[id]; if (!p || p.del) return;
  const soll = p.pos.map(x => ({ id: x.id, raum: x.raum, ...Object.fromEntries(L.abgleich(x, cfg().eigene).felder.map(f => [f.k, f.soll])) }));
  const r = window.AB.auslesen(seiten, soll, Object.keys(cfg().eigene), cfg().modelle, L.drkSoll(p.pos));
  if (!r.text.trim()) return fehler('Dieses PDF ist nur ein eingescanntes Bild, daraus kann die App keinen Text lesen. Trage die Werte bitte von Hand ein oder bitte den Großhändler um das Original-PDF.');
  if (!r.eintraege.some(e => ['tuer', 'zarge', 'element'].includes(e.art))) return fehler('In diesem PDF habe ich keine Tür- oder Zargenpositionen gefunden. Trage die Werte bitte von Hand ein.');
  for (const x of p.pos) { const e = r.ergebnis[x.id]; x.ab = e.ab; x.abq = Object.keys(e.ab); x.abz = e.quelle; x.abm = e.modell; x.abf = e.fehlt; }
  const n = (...arten) => { const l = r.eintraege.filter(e => arten.includes(e.art)); return l.some(e => e.menge == null) ? null : l.reduce((s, e) => s + e.menge, 0); };
  const tueren = n('tuer', 'element'), zargen = n('zarge', 'element');
  // Weicht die Zahl der Zargen ab, zählt diese, damit die Abweichung sichtbar bleibt.
  p.abAnzahl = tueren == null || zargen == null ? null : tueren !== L.stueck(p) ? tueren : zargen; p.frei = null;
  p.abDrk = r.druecker.ab; p.abDrkAnzahl = r.druecker.anzahl; p.drkMehr = null;
  p.abPdf = { name: datei.name, lieferschein: r.lieferschein, gelesen: gelesen(r.eintraege), wider: window.AB.widersprueche(r.eintraege, p.pos.some(x => x.drk === 'N')), uebrig: [...r.uebrig, ...r.druecker.uebrig].map(e => e.text), sonst: r.sonst.map(e => e.text) };
  sichern(p); if (route().proj === id && route().tab === 'ab') zeigen();
}

function anfrage(p) {
  const l = p.pos.filter(x => werte(x).bestellbar), d = L.drkSoll(l);
  return `Guten Tag,\n\nbitte bieten Sie mir folgende Innentüren mit Zarge an${p.name ? ', Bauvorhaben ' + p.name : ''}:\n\n${l.map(x => { const r = werte(x); return `Pos. ${p.pos.indexOf(x) + 1}: ${x.menge} Stück, ${x.raum || 'ohne Raumangabe'}\n${beschreibung(x, r)}\nWandöffnung gemessen: ${r.B} × ${r.H} mm, Wand ${r.wMin === r.wMax ? r.wMin : r.wMin + ' bis ' + r.wMax} mm`; }).join('\n\n') || '(noch keine fertige Position)'}${d.length ? '\n\nDrücker insgesamt:\n' + d.map(z => `${z.menge} Stück ${drkText({ drkModell: z.modell, schloss: z.art })}`).join('\n') : ''}\n\nBitte nennen Sie die Preise je Stück netto, getrennt nach Tür${d.length ? ', Zarge und Drücker' : ' und Zarge'}, und die Lieferzeit.\n\nMit freundlichen Grüßen\n${cfg().firma}`;
}
const mailto = (p, h) => `mailto:${encodeURIComponent(h.mail).replace('%40', '@')}?subject=${encodeURIComponent('Anfrage Innentüren ' + (p.name || ''))}&body=${encodeURIComponent(anfrage(p))}`;
function angebot(p, q) {
  return `${cfg().firma ? cfg().firma + '\n\n' : ''}Angebot vom ${datum(Date.now())}\n${[p.kunde, p.adresse].filter(Boolean).join('\n')}\n${p.name ? 'Bauvorhaben: ' + p.name + '\n' : ''}\n${p.pos.map((x, i) => `Pos. ${i + 1}: ${x.raum || 'Innentür'}\n${beschreibung(x)}, inklusive Montage\n${x.menge} × ${euro(q.zeilen[i].vk)} = ${euro(q.zeilen[i].summe)}`).join('\n\n')}\n\nNetto: ${euro(q.netto)}\nMwSt. ${String(p.mwst).replace('.', ',')} %: ${euro(q.mwst)}\nGesamt: ${euro(q.brutto)}`;
}

// Aktualisiert nur Ausgaben, nie das Feld, in dem gerade getippt wird.
function auffrischen() {
  const { tab, pos } = route(), p = P(); if (!p) return;
  if (tab === 'tuer') { const x = posVon(pos); if (!x) return; $('bild').innerHTML = oeffnung(x); $('erg').innerHTML = ergebnis(x); $('quelle').textContent = quelle(x); aktiv();
    $('bodenfehler').textContent = x.boden == null || L.bodenOk(x.boden) ? '' : `${x.boden} mm kann nicht stimmen. Hier gehört nur die Dicke von Estrich und Belag hin. Ist der Boden schon fertig, tippe auf „Ist fertig“.`; }
  if (tab === 'anf') { $('anftext').value = anfrage(p); const fertig = p.pos.some(x => werte(x).bestellbar), wahl = gewaehlt(p);
    app.querySelectorAll('[data-mail]').forEach(a => { const h = wahl.find(x => x.id === a.dataset.mail); a.hidden = !h || !fertig; if (h) a.href = mailto(p, h); }); }
  if (tab === 'ang') {
    const q = L.preis(p), fertig = p.pos.every(x => werte(x).bestellbar) && q.voll;
    q.zeilen.forEach(z => { $('v' + z.id).textContent = z.voll ? euro(z.vk) : 'Preis fehlt'; });
    $('summe').innerHTML = [['Einkauf Material', q.ek], ['Dein Aufschlag', q.material], ['Netto', q.netto], ['MwSt.', q.mwst]].map(([n, v]) => `<span>${n}</span><span>${euro(v)}</span>`).join('') + `<b>Gesamt</b><b>${euro(q.brutto)}</b>`;
    $('angtext').value = fertig ? angebot(p, q) : 'Das Angebot erscheint, sobald jedes Aufmaß fertig ist und alle Preise eingetragen sind.'; $('angkopie').disabled = !fertig;
    $('lex').innerHTML = p.pos.map((x, i) => { const z = q.zeilen[i], ok = z.voll && werte(x).bestellbar;
      return `<div class="pos"><b>${i + 1}. ${esc(x.raum || 'Ohne Raum')}</b>${ok ? `<p class="klein soft">${x.menge} Stück zu ${euro(z.vk)}</p><div class="reihe">${[['Bezeichnung', 'Innentür mit Zarge' + (x.raum ? ', ' + x.raum : '')], ['Beschreibung', beschreibung(x) + ', inklusive Montage'], ['Menge', x.menge], ['Preis', geld(z.vk)]].map(([n, v]) => `<button data-text="${esc(v)}">${n}</button>`).join('')}</div>` : '<p class="klein offen">Aufmaß oder Preis fehlt noch.</p>'}</div>`; }).join('');
  }
  if (tab === 'ab') {
    let falsch = 0, offen = 0;
    const text = (k, v) => k === 'din' ? DIN[v] : k === 'falz' ? FALZ[v] : k === 'band' ? BAND[v] : k === 'schloss' ? SCHLOSS[v] : v;
    p.pos.forEach(x => { const pdf = x.abq || []; L.abgleich(x, cfg().eigene).felder.forEach(f => {
      const el = $('s' + f.k + x.id); el.className = 'soll ' + (f.status === 'ohneSoll' ? 'offen' : f.status);
      el.textContent = f.status === 'ok' ? (pdf.includes(f.k) ? 'Stimmt überein, aus PDF' : 'Stimmt überein') : f.status === 'falsch' ? `Falsch, laut Aufmaß: ${text(f.k, f.soll)}` : f.status === 'ohneSoll' ? 'Fehlt im Aufmaß' : x.abz ? 'Nicht sicher gelesen, bitte nachsehen' : 'Noch eintragen';
      if (f.status === 'falsch') falsch++; else if (f.status !== 'ok') offen++; }); });
    const n = p.abAnzahl, soll = L.stueck(p), st = $('abnst'); st.textContent = n == null ? 'Noch eintragen' : n === soll ? 'Stimmt überein' : `Falsch, im Aufmaß sind es ${soll}`; st.className = 'klein ' + (n == null ? 'offen' : n === soll ? 'ok' : 'falsch');
    if (n == null) offen++; else if (n !== soll) falsch++;
    const d = L.drkAbgleich(p), zeige = (id, status, t) => { const el = $(id); el.className = 'soll ' + (status === 'ohneSoll' ? 'offen' : status); el.textContent = t; if (status === 'falsch') falsch++; else if (status !== 'ok') offen++; };
    zeige('sdrk', d.status, d.status === 'offen' ? (d.soll ? 'Noch eintragen' : 'Noch eintragen, 0 wenn keine dabei sind') : d.mehr === 0 ? 'Stimmt überein' : d.status === 'ok' ? `${d.mehr} mehr als im Aufmaß, von dir bestätigt` : `Falsch, laut Aufmaß: ${d.soll}`);
    $('drkmehr').innerHTML = d.status === 'falsch' && d.mehr > 0 ? `<button data-a="drkmehr" style="margin-top:8px">${d.mehr} mehr ${d.mehr === 1 ? 'ist' : 'sind'} so gewollt</button>` : '';
    d.zeilen.forEach((z, i) => {
      zeige('sdm' + i, z.status, z.status === 'offen' ? (p.abPdf ? 'Nicht sicher gelesen, bitte nachsehen' : 'Noch eintragen') : z.status === 'falsch' ? `Falsch, laut Aufmaß: ${z.menge}` : z.ist > z.menge ? `${z.ist - z.menge} mehr als im Aufmaß` : 'Stimmt überein');
      zeige('sdt' + i, z.modellStatus, { ok: 'Stimmt überein', falsch: `Falsch, laut Aufmaß: ${z.modell}`, offen: z.text ? 'Bitte bestätigen' : 'Noch eintragen', ohneSoll: 'Fehlt im Aufmaß' }[z.modellStatus]);
    });
    const geht = L.freigabeMoeglich(p, cfg().eigene), frei = geht && p.frei && p.frei.sig === L.signatur(p, cfg().eigene);
    $('frei').innerHTML = frei ? `<p class="z ok">Freigegeben</p><p>Am ${datum(p.frei.am)}. Ändert sich das Aufmaß oder die Bestätigung, erlischt die Freigabe.</p>` : `<p class="z ${falsch ? 'falsch' : geht ? 'ok' : 'offen'}">${falsch ? falsch + (falsch === 1 ? ' Abweichung' : ' Abweichungen') : geht ? 'Alles stimmt überein' : offen + (offen === 1 ? ' Angabe offen' : ' Angaben offen')}</p>${falsch ? '<p>Lass die Auftragsbestätigung vom Großhändler korrigieren, bevor du freigibst.</p>' : ''}<button class="voll" data-a="frei" ${geht ? '' : 'disabled'}>Bestellung freigeben</button>`;
  }
}
function zeigen() {
  const { proj, tab, pos } = route(), p = S[proj];
  if (proj === 'hersteller') app.innerHTML = ANSICHT.hersteller();
  else if (!p?.pos || p.del) app.innerHTML = ANSICHT.start();
  else if (tab === 'tuer' && posVon(pos)) app.innerHTML = ANSICHT.tuer(p, posVon(pos));
  else if (['anf', 'ang', 'ab'].includes(tab)) app.innerHTML = p.pos.length ? ANSICHT[tab](p) : kopf(p, tab) + '<p class="soft">Nimm zuerst eine Tür auf.</p>';
  else app.innerHTML = ANSICHT.auf(p);
  if (p && (p.pos.length || tab === 'tuer')) auffrischen();
}
window.addEventListener('hashchange', () => { zeigen(); scrollTo(0, 0); });

// ---- Eingabe ----
function lesen(el) {
  const v = el.value.trim(), t = el.dataset.t;
  if (!t) return el.value; if (v === '') return t === 'menge' ? 1 : t === 'dez' ? 0 : null;
  if (t === 'mm') return L.mm(v);
  const z = Number(t === 'geld' || t === 'dez' ? (v.includes(',') ? v.replace(/\./g, '').replace(',', '.') : v) : v);
  if (!isFinite(z) || z < 0) return t === 'dez' ? 0 : t === 'menge' ? 1 : null;
  return t === 'menge' ? Math.max(1, Math.round(z)) : z;
}
const falsch = el => { const v = lesen(el), a = el.id[0]; return el.value.trim() !== '' && el.dataset.t && (v == null || (/^[bhw]\d$/.test(el.id) && !L.gueltig(a, v)) || (el.id === 'boden' && !L.bodenOk(v)) || ((el.dataset.t === 'dez' || el.dataset.t === 'menge') && !/^[\d.,]+$/.test(el.value.trim()))); };
app.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset.cfg) { cfg()[el.dataset.cfg] = el.value; return sichern(cfg()); }
  if (el.dataset.drk) { const p = P(), z = L.drkSoll(p.pos)[el.dataset.drk]; ((p.abDrk ||= {})[z.k] ||= { text: '' })[el.dataset.k] = lesen(el); el.removeAttribute('aria-invalid'); sichern(p); return auffrischen(); }
  if (!el.dataset.f) return;
  const p = P(), weg = el.dataset.f.split('.'); let o = p;
  if (weg[0] === 'pos') { o = posVon(weg[1]); weg.splice(0, 2); }
  if (weg[0] === 'ab') { o.ab ||= {}; if (o.abq) o.abq = o.abq.filter(k => k !== weg[1]); }
  while (weg.length > 1) o = o[weg.shift()];
  o[weg[0]] = lesen(el);
  if (weg[0] === 'bodenArt') { o.boden = el.value === 'F' ? 0 : null; $('boden').value = ''; $('bodenfeld').hidden = el.value === 'F'; }
  if (weg[0] === 'drk') $('drkfeld').hidden = el.value !== 'J';
  el.removeAttribute('aria-invalid'); sichern(p); auffrischen();
});
app.addEventListener('focusout', e => { const el = e.target; if (!el.dataset?.t) return;
  if (falsch(el)) el.setAttribute('aria-invalid', 'true'); else if (el.dataset.t === 'mm' && el.value.trim()) el.value = lesen(el); });
const FOLGE = ['b0', 'b1', 'b2', 'h0', 'h1', 'boden', 'w0', 'w1', 'w2'];
function aktiv() { app.querySelectorAll('.oeff g').forEach(g => g.classList.toggle('an', g.dataset.ziel === document.activeElement?.id)); }
app.addEventListener('focusin', e => { if (FOLGE.includes(e.target.id)) e.target.select(); if (route().tab === 'tuer') aktiv(); });
function weiter(id) { let n = FOLGE[FOLGE.indexOf(id) + 1]; if (n === 'boden' && $('bodenfeld').hidden) n = 'w0'; if (n) $(n).focus(); else $(id).blur(); }
app.addEventListener('keydown', e => { if (e.key === 'Enter' && FOLGE.includes(e.target.id)) { e.preventDefault(); if (!falsch(e.target)) weiter(e.target.id); } });

// ---- Aktionen ----
function melden(t, ms = 6000) { const m = $('meldung'); m.textContent = t; m.hidden = false; clearTimeout(melden.t); melden.t = setTimeout(() => { m.hidden = true; }, ms); }
function fragen(text, ja) {
  const d = document.createElement('dialog'); d.innerHTML = '<p></p><div class="reihe"><button class="voll" value="1">Löschen</button><button value="">Behalten</button></div>';
  d.querySelector('p').textContent = text; d.onclick = e => { if (e.target.tagName === 'BUTTON') { const j = e.target.value; d.close(); if (j) ja(); } }; d.onclose = () => d.remove(); document.body.append(d); d.showModal();
}
const AKTION = {
  projekt() { const p = neuProj(); sichern(p); location.hash = p.id + '-auf'; },
  beispiel() {
    const p = Object.assign(neuProj(), { name: 'Beispiel Musterweg 4', kunde: 'Familie Muster', aufschlag: 25 });
    p.pos = [{ raum: 'Bad', b: [886, 885, 888], h: [2006, 2007], w: [127, 129, 128], boden: 0, din: 'L', band: '2', herst: 'WESTAG', modell: 'CPL weiß', schloss: 'WC', ekD: 24, ekT: 145, ekZ: 118, mont: 95 },
      { raum: 'Schlafzimmer', b: [889, 887, 886], h: [2128, 2129], w: [103, 104, 103], boden: 120, din: 'R', band: '2', herst: 'PRÜM', modell: 'CPL weiß', ekD: 18, ekT: 145, ekZ: 109, mont: 95 },
      { raum: 'Abstellraum', b: [702, 700, 704], h: [2008, 2007], w: [118, 117, 119], boden: 0, din: 'L', band: '2', herst: 'GARANT', modell: 'CPL weiß' }].map(x => ({ ...neuPos(), schloss: 'BB', drk: 'J', drkModell: 'L-Form Edelstahl matt', ...x }));
    sichern(p); location.hash = p.id + '-auf';
  },
  tuer() { const p = P(), x = neuPos(p.pos.at(-1)); x.schloss = schlossVor(p.pos); p.pos.push(x); sichern(p); location.hash = `${p.id}-tuer-${x.id}`; },
  tuerweg() { fragen('Diese Tür mit allen Maßen löschen?', () => { const p = P(); p.pos = p.pos.filter(x => x.id !== route().pos); sichern(p); location.hash = p.id + '-auf'; }); },
  projektweg() { fragen('Dieses Projekt mit allen Türen löschen?', () => { const p = P(); p.del = true; sichern(p); location.hash = 'start'; }); },
  async funk() { const t = `Version ${VERSION}, ${navigator.userAgent}\n${Geraet.protokoll()}`; try { await navigator.clipboard.writeText(t); melden('Protokoll kopiert.'); } catch { melden('Kopieren ging nicht.'); } },
  drkmehr() { const p = P(); p.drkMehr = L.drkAbgleich(p).mehr; sichern(p); auffrischen(); },
  frei() { const p = P(); if (!L.freigabeMoeglich(p, cfg().eigene)) return; p.frei = { am: Date.now(), sig: L.signatur(p, cfg().eigene) }; sichern(p); auffrischen(); },
  async senden() {
    const f = austauschDatei();
    if (teilbar()) { try { return await navigator.share({ files: [f], title: 'Aufmaß-Projekte' }); } catch (e) { if (e.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    melden('Die Datei liegt in deinen Downloads. Häng sie an eine E-Mail an dich selbst.');
  },
  gsichern() {
    const name = $('gname').value.trim(), mail = $('gmail').value.trim(), id = $('gid').value, l = cfg().haendler;
    const m = !name ? 'Name fehlt.' : !mailOk(mail) ? 'Bitte eine gültige E-Mail-Adresse eintragen.' : l.some(h => h.id !== id && h.mail.toLowerCase() === mail.toLowerCase()) ? 'Diese E-Mail-Adresse ist schon hinterlegt.' : '';
    if (m) { $('gfehler').textContent = m; return; }
    const alt = l.find(h => h.id === id), neu = alt || { id: 'h' + neuId() }; Object.assign(neu, { name, mail }); if (!alt) l.push(neu);
    sichern(cfg());
    if (route().tab === 'anf') { const p = P(); (p.haendlerIds ||= []).push(neu.id); delete p.haendler; delete p.mail; sichern(p); }
    zeigen();
  },
  hsichern() {
    const n = $('hname').value.trim(), { tab, fehler } = L.tabelleLesen($('htab').value);
    const m = !n ? 'Name fehlt.' : fehler.length ? `Zeile ${fehler.join(', ')}: bitte Nennmaß, von und bis eintragen.` : !tab.length ? 'Trage mindestens ein Nennmaß ein.' : '';
    if (m) { $('hfehler').textContent = m; return; }
    cfg().eigene[n] = { tab }; sichern(cfg()); zeigen();
  }
};
app.addEventListener('click', async e => {
  const g = e.target.closest('[data-ziel]'); if (g) return $(g.dataset.ziel).focus();
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.a) AKTION[b.dataset.a]();
  if (b.dataset.hweg) fragen(`${b.dataset.hweg} löschen?`, () => { delete cfg().eigene[b.dataset.hweg]; sichern(cfg()); zeigen(); });
  if (b.dataset.k) {
    const bericht = $('bericht').firstElementChild; window.Austausch.entscheiden(S, konflikte[+b.dataset.k], b.dataset.w === 'datei', GERAET); konflikte.splice(+b.dataset.k, 1); lokal();
    zeigen(); $('bericht').append(bericht); return konflikteZeigen();
  }
  if (b.dataset.gweg) fragen('Diesen Großhändler löschen?', () => { cfg().haendler = cfg().haendler.filter(h => h.id !== b.dataset.gweg); sichern(cfg()); zeigen(); });
  if (b.dataset.gedit) { const h = cfg().haendler.find(x => x.id === b.dataset.gedit); $('gid').value = h.id; $('gname').value = h.name; $('gmail').value = h.mail; $('gname').focus(); }
  if (b.dataset.hedit) { $('hname').value = b.dataset.hedit; $('htab').value = (cfg().eigene[b.dataset.hedit] || L.HERSTELLER[b.dataset.hedit]).tab.map(z => z.join('  ')).join('\n'); $('hname').focus(); }
  if (b.dataset.zarge) { const p = P(); posVon(route().pos).sws = +b.dataset.zarge; $('sws').value = b.dataset.zarge; sichern(p); return auffrischen(); }
  if (b.dataset.drkmodell) {
    const p = P(), z = L.drkAbgleich(p).zeilen[b.dataset.drkmodell], k = 'drücker ' + z.modell.toLowerCase(), m = cfg().modelle ||= {};
    m[k] = [...new Set([...(m[k] || []), z.text])]; sichern(cfg());
    for (const y of L.drkAbgleich(p).zeilen) if (y.text === z.text && y.modell.toLowerCase() === z.modell.toLowerCase() && !y.istModell) p.abDrk[y.k].modell = y.modell;
    sichern(p); const oben = scrollY; zeigen(); scrollTo(0, oben); return;
  }
  if (b.dataset.modell) { // einmal bestätigt, gilt der Wortlaut auch für die übrigen Türen und künftige Bestätigungen
    const p = P(), x = posVon(b.dataset.modell), k = x.modell.toLowerCase(), m = cfg().modelle ||= {};
    m[k] = [...new Set([...(m[k] || []), x.abm])]; sichern(cfg());
    for (const y of p.pos) if (y.abm === x.abm && y.modell.toLowerCase() === k && !y.ab?.modell) { (y.ab ||= {}).modell = y.modell; y.abq = [...(y.abq || []), 'modell']; }
    sichern(p); const oben = scrollY; zeigen(); scrollTo(0, oben); return;
  }
  if (b.dataset.text) { try { await navigator.clipboard.writeText(b.dataset.text); melden('Kopiert: ' + b.dataset.text); } catch { melden('Kopieren ging nicht. Zum Abtippen: ' + b.dataset.text); } }
  if (b.dataset.kopie) { const t = $(b.dataset.kopie); try { await navigator.clipboard.writeText(t.value); melden('Text kopiert.'); } catch { t.focus(); t.select(); melden('Text ist markiert. Bitte von Hand kopieren.'); } }
});

// ---- Übertragung zwischen Handy und PC ----
// Als .txt, weil Chrome auf Android .json nicht teilt.
function austauschDatei() {
  const d = new Date(), z = n => String(n).padStart(2, '0');
  return new File([JSON.stringify({ aufmass: 1, daten: S })], `aufmass-${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}.txt`, { type: 'text/plain' });
}
function teilbar() { try { return matchMedia('(pointer: coarse)').matches && !!navigator.canShare?.({ files: [new File(['x'], 'x.txt', { type: 'text/plain' })] }); } catch { return false; } }
let konflikte = [];
async function oeffnen(datei) {
  let r;
  try { const inhalt = window.Austausch.lesen(await datei.text()); [...inhalt.projekte, inhalt.cfg].forEach(L.umziehen); r = window.Austausch.einspielen(S, inhalt, GERAET); }
  catch { return melden('Diese Datei stammt nicht aus der Aufmaß-App.'); }
  lokal(); konflikte = r.beide;
  if (location.hash === '#start' || location.hash === '') zeigen(); else { location.hash = 'start'; await new Promise(f => setTimeout(f, 50)); }
  const z = (l, t) => l.length ? `<p><b>${t}:</b> ${l.map(n => esc(n || 'Ohne Namen')).join(', ')}</p>` : '';
  $('bericht').innerHTML = `<div class="erg" style="margin-top:16px"><p class="st ok">Datei geöffnet</p>${z(r.neu, 'Neu dazugekommen')}${z(r.aktualisiert, 'Aktualisiert')}${z(r.geloescht, 'Auf dem anderen Gerät gelöscht, hier auch entfernt')}${z(r.hierNeuer, 'Hier schon neuer als in der Datei, nichts geändert')}${r.neu.length + r.aktualisiert.length + r.geloescht.length + r.hierNeuer.length + r.beide.length ? '' : '<p>Alles war schon auf dem gleichen Stand.</p>'}<div id="konflikte"></div></div>`;
  konflikteZeigen(); if (!lokalOk) melden('Achtung: Dieses Gerät konnte die Projekte nicht speichern.'); $('bericht').scrollIntoView({ block: 'nearest' });
}
function konflikteZeigen() {
  const zeit = p => p.del ? 'gelöscht' : new Date(p.updated).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }) + ', ' + p.pos.length + (p.pos.length === 1 ? ' Tür' : ' Türen');
  $('konflikte').innerHTML = konflikte.map((d, i) => `<div class="pos"><p class="st falsch">Auf beiden Geräten geändert: ${esc(d.name || S[d.id].name || 'Ohne Namen')}</p><p>Dieses Gerät: ${zeit(S[d.id])}<br>Datei: ${zeit(d)}</p><p class="klein">Der andere Stand geht dabei verloren.</p><div class="reihe"><button data-k="${i}" data-w="hier">Stand hier behalten</button><button data-k="${i}" data-w="datei">Stand aus der Datei nehmen</button></div></div>`).join('');
}
app.addEventListener('change', async e => {
  if (e.target.dataset.h) {
    const p = P(), id = e.target.dataset.h; p.haendlerIds = (p.haendlerIds || []).filter(x => x !== id); if (e.target.checked) p.haendlerIds.push(id);
    sichern(p); return auffrischen();
  }
  if (e.target.id === 'abpdf' && e.target.files[0]) { const f = e.target.files[0]; e.target.value = ''; return abLaden(f); }
  if (e.target.id === 'laden' && e.target.files[0]) { const f = e.target.files[0]; e.target.value = ''; oeffnen(f); }
});

// ---- Messgerät ----
function messwert(v) {
  if (route().tab !== 'tuer') return melden(`Gemessen: ${v} mm. Öffne eine Tür, um den Wert zu übernehmen.`);
  // Ohne angetipptes Feld gilt das erste leere, damit kein fertiges Maß überschrieben wird.
  let id = FOLGE.includes(document.activeElement?.id) ? document.activeElement.id : FOLGE.find(k => k !== 'boden' && $(k).value === '');
  if (!id) return melden(`Gemessen: ${v} mm. Alle Maße sind schon eingetragen. Tippe ein Feld an, um es neu zu messen.`);
  if (id === 'boden') id = 'w0';
  if (!L.gueltig(id[0], v)) return melden(`${v} mm passt nicht zu diesem Feld. Steht das Gerät auf Meter?`);
  Geraet.notiere(`${v} mm in Feld ${id}`);
  const el = $(id); el.focus(); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); weiter(id);
}
const fenster = html => { const d = document.createElement('dialog'); d.innerHTML = html; d.onclose = () => d.remove(); document.body.append(d); d.showModal(); return d; };
const NEUSTART = 'Schalte das Messgerät aus und wieder ein und prüfe, ob auf seinem Display das Bluetooth-Zeichen zu sehen ist. Fehlt es, drücke dort zweimal die Bluetooth-Taste. Schließe andere Apps, die damit verbunden sind.';
function geraetStand(stand, name, stumm) {
  if (stand === 'schwierig') return melden('Das Messgerät antwortet nicht. ' + NEUSTART, 15000);
  const vorher = $('bt').dataset.stand; $('bt').dataset.stand = stand;
  $('bt').textContent = { verbindet: 'Verbinde …', verbunden: 'Verbunden', aus: 'Messgerät' }[stand];
  if (stand === 'verbunden') stumm ? melden(name + ' ist verbunden, sendet aber noch nichts. Miss einmal. Kommt kein Wert an, gilt: ' + NEUSTART, 15000) : melden(name + ' ist verbunden.');
  if (stand === 'verbindet' && vorher === 'verbunden') melden('Verbindung verloren. Schalte das Messgerät ein, die App verbindet sich von selbst neu.');
}
function geraetMenue() {
  const an = $('bt').dataset.stand === 'verbunden', name = esc(Geraet.bekannt());
  const d = fenster(`<h2 style="margin-top:0">${name}</h2><p>${an ? 'Das Messgerät ist verbunden.' : 'Die App sucht das Messgerät. Manche Geräte schalten sich nach etwa fünf Minuten ohne Messung ab. Klappt es nicht: ' + NEUSTART}</p><div class="reihe"><button class="voll" value="">${an ? 'Schließen' : 'Weiter suchen'}</button><button value="neu">Anderes Gerät</button><button value="aus">${an ? 'Trennen' : 'Suche beenden'}</button></div>`);
  d.onclick = e => { if (e.target.tagName !== 'BUTTON') return; const w = e.target.value; d.close(); if (w) Geraet.trennen(); if (w === 'neu') messgeraet(false); };
}
async function messgeraet(alle) {
  const hilfe = 'Hier geht die direkte Verbindung nicht. Maße kannst du eintippen. Arbeitet dein Messgerät als Bluetooth-Tastatur, tippt es den Wert ins markierte Feld.';
  if (!navigator.bluetooth) return melden(hilfe);
  let dev;
  try { dev = await Geraet.auswaehlen(alle); }
  catch (e) {
    if (e.name !== 'NotFoundError') return melden(e.name === 'SecurityError' ? hilfe : 'Die Suche hat nicht geklappt. Ist Bluetooth am Handy eingeschaltet?');
    if (alle) return;
    const d = fenster('<h2 style="margin-top:0">Messgerät nicht dabei?</h2><p>Die Liste zeigt zuerst nur Geräte, die die App am Namen erkennt. Du kannst auch alle Bluetooth-Geräte in der Nähe anzeigen.</p><div class="reihe"><button class="voll" value="1">Alle Geräte anzeigen</button><button value="">Schließen</button></div>');
    d.onclick = x => { if (x.target.tagName === 'BUTTON') { const ja = x.target.value; d.close(); if (ja) messgeraet(true); } };
    return;
  }
  melden('Verbinde …');
  try { const g = await Geraet.verbinden(dev, { wert: messwert, stand: geraetStand }); if (g.bekannt === false) fremdesGeraet(g); }
  catch { melden('Verbindung fehlgeschlagen. ' + NEUSTART, 15000); }
}
function fremdesGeraet(g) {
  $('meldung').hidden = true;
  const zeilen = [`Gerät: ${g.name}`, `App-Version ${VERSION}`];
  const d = fenster('<h2 style="margin-top:0">Dieses Gerät kennt die App noch nicht</h2><p>Miss jetzt zwei- bis dreimal und mach dann ein Bildschirmfoto davon. Notiere dazu, was das Gerät angezeigt hat.</p><pre id="funk"></pre><div class="reihe"><button class="voll" id="funktext">Text kopieren</button><button value="zu">Schließen</button></div>');
  const zeichne = () => { d.querySelector('#funk').textContent = zeilen.join('\n'); };
  zeichne(); d.onclick = async e => {
    if (e.target.value === 'zu') d.close();
    if (e.target.id === 'funktext') { try { await navigator.clipboard.writeText(zeilen.join('\n')); e.target.textContent = 'Kopiert'; } catch { e.target.textContent = 'Ging nicht, bitte Bildschirmfoto'; } }
  };
  d.onclose = () => { g.trennen(); d.remove(); };
  g.erkunden(z => { zeilen.push(z); if (zeilen.length > 60) zeilen.splice(40, 1); zeichne(); }).catch(() => {});
}
$('bt').addEventListener('click', () => Geraet.bekannt() ? geraetMenue() : messgeraet(false));
zeigen(); konto();
if (!window.claude) {
  navigator.storage?.persist?.().catch(() => {});
  addEventListener('dragover', e => e.preventDefault());
  addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (!f) return; if (/\.pdf$/i.test(f.name)) route().tab === 'ab' && $('abpdf') ? abLaden(f) : melden('Öffne zuerst im Projekt „Bestellung“ und zieh das PDF dann hierher.'); else oeffnen(f); });
  const nachziehen = () => { if (einlesen() && !app.contains(document.activeElement)) zeigen(); };
  addEventListener('storage', e => { if (e.key === 'aufmass1') nachziehen(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) nachziehen(); });
  addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && ['laden', 'abpdf'].includes(e.target.htmlFor)) { e.preventDefault(); $(e.target.htmlFor).click(); } });
}
if (!window.claude && isSecureContext && 'serviceWorker' in navigator) {
  const sw = navigator.serviceWorker; let neu = false, vorher = !!sw.controller;
  // Nicht mitten in einer Eingabe oder mit verbundenem Messgerät neu laden, dann beim nächsten Wechsel.
  const neuLaden = () => { if (neu && !Geraet.bekannt() && !/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName) && !document.querySelector('dialog[open]')) { neu = false; location.reload(); } };
  sw.addEventListener('controllerchange', () => { neu = vorher; vorher = true; neuLaden(); });
  sw.register('sw.js', { updateViaCache: 'none' }).then(r => document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); neuLaden(); })).catch(() => {});
  addEventListener('hashchange', neuLaden);
}
}
