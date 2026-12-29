// Bluetooth-Entfernungsmesser über Web Bluetooth (Chrome/Edge, nicht Safari).
// Leica: Messwert als float32 in Metern (seichter/d2relay). Bosch GLM: Paket C0 55 10 06 (ketan, GLM 50 C).
{
const LEICA = '3ab10100-f831-4395-b29d-570977d5bf94', LEICA_WERT = '3ab10101-f831-4395-b29d-570977d5bf94';
const BOSCH_NEU = '0000fde8-0000-1000-8000-00805f9b34fb', BOSCH = '02a6c0d0-0451-4000-b000-fb3210111989', BOSCH_WERT = '02a6c0d1-0451-4000-b000-fb3210111989';
function leica(d) { return d.byteLength >= 4 ? Math.round(d.getFloat32(0, true) * 1000) : null; }
// Art 04 bis 07 ist die Einzelmessung: Die unteren zwei Bit unterscheiden sich je nach Einstellung am Gerät (05 und 06 sind belegt).
// Aufbau nach emlama/glm-mcp und xg590/Bosch-GLM-50-27-CG: C0 55 10, Art, Merker, Zähler (2 Byte), drei float32 in Metern, Prüfsumme.
function bosch(d) {
  if (d.byteLength < 11 || d.getUint8(0) !== 0xc0 || d.getUint8(1) !== 0x55 || d.getUint8(2) !== 0x10 || d.getUint8(3) >> 2 !== 1) return null;
  return Math.round(d.getFloat32(7, true) * 1000);
}
// Das Gerät schickt eine Messung manchmal mehrfach. Liefert true, wenn das Paket schon da war.
// Der Zähler steigt mit jeder Messung. Bleibt er trotz anderem Maß stehen, taugt er bei diesem Gerät nicht, dann zählt nur die Zeit.
function doppeltFilter() {
  let alt = null, zaehlt = true;
  return (mm, nr, zeit) => {
    const v = alt, gleich = v && v.mm === mm;
    if (v && nr && v.nr === nr && !gleich) zaehlt = false;
    if (gleich && (zeit - v.zeit < 1000 || (zaehlt && nr && v.nr === nr))) return true;
    alt = { mm, nr, zeit }; return false;
  };
}
// Web Bluetooth zeigt nur Dienste, die vorher genannt wurden. Diese kommen in Messgeräten und Funkmodulen häufig vor.
const kurz = n => `0000${n}-0000-1000-8000-00805f9b34fb`;
const HAEUFIG = ['180a', '180f', 'ffe0', 'ffe5', 'fff0', 'ffb0', 'ff00', 'ff10', 'ffd0', 'ffc0', 'fee0', 'fee7', 'fe59', 'ae00', 'ae30', 'abf0', 'cbbb'].map(kurz)
  .concat('6e400001-b5a3-f393-e0a9-e50e24dcca9e', '49535343-fe7d-4ae5-8fa9-9fafd205e455', '0003cdd0-0000-1000-8000-00805f9b0131', '569a1101-b87f-490c-92cb-11ba5ea5167c', '0783b03e-8535-b5a0-7140-a304d2495cb7', 'e7810a71-73ae-499d-8c15-faa9aef0c3f2', 'f000ffc0-0451-4000-b000-000000000000');
const NAMEN = ['DISTO', 'Bosch', 'BOSCH', 'GLM', 'WDM', 'Würth', 'WÜRTH', 'Wuerth', 'WUERTH', 'Wurth', 'WURTH'];
const zeige = u => /^0000....-0000-1000-8000-00805f9b34fb$/.test(u) ? u.slice(4, 8) : u;
const hex = d => Array.from(new Uint8Array(d.buffer, d.byteOffset, d.byteLength), x => x.toString(16).padStart(2, '0')).join(' ');

async function auswaehlen(alle) {
  const optionalServices = [LEICA, BOSCH, BOSCH_NEU, ...HAEUFIG];
  return navigator.bluetooth.requestDevice(alle ? { acceptAllDevices: true, optionalServices } : { filters: [{ services: [LEICA] }, { services: [BOSCH] }, ...NAMEN.map(namePrefix => ({ namePrefix }))], optionalServices });
}
// ---- Protokoll zur Fehlersuche, bleibt auf dem Gerät ----
let zeilen = []; try { zeilen = JSON.parse(localStorage.getItem('aufmassFunk')) || []; } catch {}
function notiere(t) {
  zeilen.push(new Date().toLocaleString('de-DE') + ' ' + t); if (zeilen.length > 200) zeilen.splice(0, zeilen.length - 200);
  try { localStorage.setItem('aufmassFunk', JSON.stringify(zeilen)); } catch {}
}

// ---- Verbindung ----
const warte = ms => new Promise(r => setTimeout(r, ms));
const frist = (p, ms) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error('keine Antwort')), ms); })]).finally(() => clearTimeout(t)); };
let dev = null, lauf = 0, hoert = null, sucht = false, melde = {}, schonDa = doppeltFilter();
const ueberwacht = new WeakSet(), SYNC = new Uint8Array([0xc0, 0x55, 0x02, 0x01, 0x00, 0x1a]);
// Der Bosch meldet sich im Betrieb etwa alle 1,5 Sekunden. Manchmal nimmt er eine Verbindung an, schickt aber nichts mehr, dann hilft nur neu verbinden oder aus- und einschalten.
let zuletzt = 0, pakete = 0, waechter = 0;
const antwortet = { ja: () => { try { return localStorage.getItem('aufmassFunkAntwort') === '1'; } catch { return false; } }, merken: () => { try { localStorage.setItem('aufmassFunkAntwort', '1'); } catch {} } };
async function lebt(c, ms) {
  const n = pakete; await frist(c.writeValueWithResponse(SYNC), 10000);
  for (let t = 0; t < ms; t += 250) { if (pakete > n) return true; await warte(250); }
  return pakete > n;
}
function bewachen(d, c) {
  clearInterval(waechter); let prueft = false; const ab = hoert;
  waechter = setInterval(async () => {
    if (hoert !== ab || !d.gatt.connected) return clearInterval(waechter);
    if (prueft || sucht || document.hidden || pakete < 3 || Date.now() - zuletzt < 12000) return;
    prueft = true; let ok = false; try { ok = await lebt(c, 5000); } catch {}
    prueft = false; if (ok || hoert !== ab || d !== dev) return;
    clearInterval(waechter); notiere('Gerät sendet nichts mehr, verbinde neu'); ab.abort();
    if (d.gatt.connected) d.gatt.disconnect(); suchen();
  }, 4000);
}

// Eine Verbindung aufbauen. Scheitert ein Schritt, wird ganz getrennt: Ein halb verbundenes Gerät ist sonst für jeden weiteren Versuch besetzt.
async function oeffnen(d) {
  hoert?.abort(); const ab = hoert = new AbortController();
  try {
    const gatt = await frist(d.gatt.connect(), 25000);
    let dienste = []; try { dienste = await frist(gatt.getPrimaryServices(), 15000); } catch (e) { if (e.name !== 'NotFoundError') throw e; }
    const s = dienste.find(x => [LEICA, BOSCH, BOSCH_NEU].includes(x.uuid));
    if (!s) return { bekannt: false, dienste };
    const istLeica = s.uuid === LEICA, c = await frist(s.getCharacteristic(istLeica ? LEICA_WERT : BOSCH_WERT), 10000);
    c.addEventListener('characteristicvaluechanged', e => {
      const p = e.target.value; zuletzt = Date.now(); pakete++;
      const v = istLeica ? leica(p) : bosch(p);
      if (p.byteLength > 4 || istLeica) notiere('< ' + hex(p));
      if (!(v > 0)) return;
      if (schonDa(v, istLeica ? 0 : p.getUint16(5, true), Date.now())) return notiere(`${v} mm doppelt gesendet, nicht eingetragen`);
      melde.wert(v);
    }, { signal: ab.signal });
    await frist(c.startNotifications(), 10000);
    if (istLeica) return { bekannt: true };
    pakete = 0;
    const ok = await lebt(c, 4000) || await lebt(c, 4000);
    if (ok) antwortet.merken(); else { notiere('Keine Antwort vom Gerät'); if (antwortet.ja()) throw new Error('Gerät antwortet nicht'); }
    if (hoert === ab) bewachen(d, c);
    return { bekannt: true, stumm: !ok };
  } catch (e) { ab.abort(); if (hoert === ab) try { d.gatt.disconnect(); } catch {} notiere(`Fehler: ${e.name} ${e.message}`); throw e; }
}
// Neues Gerät verbinden. an: { wert(mm), stand('verbindet' | 'verbunden' | 'aus', name) }
async function verbinden(d, an) {
  trennen(); dev = d; melde = an; schonDa = doppeltFilter(); const n = lauf, name = d.name || 'ohne Namen';
  if (!ueberwacht.has(d)) { ueberwacht.add(d); d.addEventListener('gattserverdisconnected', () => { if (d === dev && !sucht) { notiere('Verbindung abgerissen'); suchen(); } }); }
  sucht = true; melde.stand('verbindet', name); notiere('Verbinde ' + name);
  try {
    for (let i = 0; ; i++) {
      try {
        const g = await oeffnen(d); if (n !== lauf) return { name, abgebrochen: true };
        if (!g.bekannt) { dev = null; melde.stand('aus', name); return { name, bekannt: false, trennen: () => d.gatt.disconnect(), erkunden: z => erkunden(g.dienste, z) }; }
        notiere('Verbunden'); melde.stand('verbunden', name, g.stumm); return { name, bekannt: true };
      } catch (e) { if (n !== lauf) return { name, abgebrochen: true }; if (i === 3) { dev = null; melde.stand('aus', name); throw e; } await warte(1500); }
    }
  } finally { if (n === lauf) sucht = false; }
}
// Bekanntes Gerät ohne neue Auswahl wiederfinden, zum Beispiel nachdem es sich selbst abgeschaltet hat.
async function suchen() {
  if (!dev || sucht) return;
  const d = dev, n = lauf, ende = Date.now() + 10 * 60000; sucht = true; melde.stand('verbindet', d.name);
  for (let i = 0; Date.now() < ende; i++) {
    await warte(Math.min(500 + 1000 * i, 4000)); if (n !== lauf) return;
    try { const g = await oeffnen(d); if (n !== lauf) { if (d !== dev) d.gatt.disconnect(); return; } sucht = false; notiere('Wieder verbunden'); return melde.stand('verbunden', d.name, g.stumm); } catch { if (n !== lauf) return; if (i === 3) melde.stand('schwierig', d.name); }
  }
  sucht = false; notiere('Suche beendet'); melde.stand('aus', d.name);
}
function trennen() {
  const d = dev; lauf++; sucht = false; dev = null; hoert?.abort();
  if (d) { notiere('Getrennt'); try { d.gatt.disconnect(); } catch {} melde.stand('aus', d.name); }
}
// Beim Zurückkehren in die App: Der Browser meldet einen Abriss im Hintergrund nicht immer.
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden && dev && !dev.gatt.connected) suchen(); });
// Listet auf, was ein fremdes Gerät anbietet und sendet. Schreibt nichts ans Gerät und liest keine Seriennummer.
async function erkunden(dienste, aufZeile) {
  if (!dienste.length) return aufZeile('Keine bekannten Dienste gefunden.');
  const INFO = { '2a29': 'Hersteller', '2a24': 'Modell', '2a26': 'Firmware' };
  for (const s of dienste) {
    let cs = []; try { cs = await s.getCharacteristics(); } catch {}
    const hoeren = [];
    aufZeile('Dienst ' + zeige(s.uuid));
    for (const c of cs) {
      const u = zeige(c.uuid), p = c.properties;
      if (INFO[u] && p.read) { try { aufZeile(`  ${INFO[u]}: ${new TextDecoder().decode(await c.readValue())}`); } catch {} continue; }
      if (s.uuid === kurz('180a')) continue;
      aufZeile(`  ${u} ${['read', 'write', 'writeWithoutResponse', 'notify', 'indicate'].filter(k => p[k]).join(' ')}`);
      if (p.notify || p.indicate) hoeren.push(c);
    }
    for (const c of hoeren) {
      c.addEventListener('characteristicvaluechanged', e => aufZeile(`> ${zeige(c.uuid)}: ${hex(e.target.value)}`));
      try { await c.startNotifications(); } catch { aufZeile(`  ${zeige(c.uuid)} lässt sich nicht abhören`); }
    }
  }
}
const api = { auswaehlen, verbinden, suchen, trennen, notiere, protokoll: () => zeilen.join('\n'), bekannt: () => dev?.name || '', leica, bosch, doppeltFilter };
if (typeof module !== 'undefined') module.exports = api; else window.Geraet = api;
}
