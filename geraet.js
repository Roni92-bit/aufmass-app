// Bluetooth-Entfernungsmesser über Web Bluetooth (Chrome/Edge, nicht Safari).
// Leica: Messwert als float32 in Metern (seichter/d2relay). Bosch GLM: Paket C0 55 10 06 (ketan, GLM 50 C).
{
const LEICA = '3ab10100-f831-4395-b29d-570977d5bf94', LEICA_WERT = '3ab10101-f831-4395-b29d-570977d5bf94';
const BOSCH = '02a6c0d0-0451-4000-b000-fb3210111989', BOSCH_WERT = '02a6c0d1-0451-4000-b000-fb3210111989';
function leica(d) { return d.byteLength >= 4 ? Math.round(d.getFloat32(0, true) * 1000) : null; }
function bosch(d) {
  if (d.byteLength < 11 || d.getUint8(0) !== 0xc0 || d.getUint8(1) !== 0x55 || d.getUint8(2) !== 0x10 || d.getUint8(3) !== 0x06) return null;
  return Math.round(d.getFloat32(7, true) * 1000);
}
// Web Bluetooth zeigt nur Dienste, die vorher genannt wurden. Diese kommen in Messgeräten und Funkmodulen häufig vor.
const kurz = n => `0000${n}-0000-1000-8000-00805f9b34fb`;
const HAEUFIG = ['180a', '180f', 'ffe0', 'ffe5', 'fff0', 'ffb0', 'ff00', 'ff10', 'ffd0', 'ffc0', 'fee0', 'fee7', 'fe59', 'ae00', 'ae30', 'abf0', 'cbbb'].map(kurz)
  .concat('6e400001-b5a3-f393-e0a9-e50e24dcca9e', '49535343-fe7d-4ae5-8fa9-9fafd205e455', '0003cdd0-0000-1000-8000-00805f9b0131', '569a1101-b87f-490c-92cb-11ba5ea5167c', '0783b03e-8535-b5a0-7140-a304d2495cb7', 'e7810a71-73ae-499d-8c15-faa9aef0c3f2', 'f000ffc0-0451-4000-b000-000000000000');
const NAMEN = ['DISTO', 'Bosch GLM', 'WDM', 'Würth', 'WÜRTH', 'Wuerth', 'WUERTH', 'Wurth', 'WURTH'];
const zeige = u => /^0000....-0000-1000-8000-00805f9b34fb$/.test(u) ? u.slice(4, 8) : u;
const hex = d => Array.from(new Uint8Array(d.buffer, d.byteOffset, d.byteLength), x => x.toString(16).padStart(2, '0')).join(' ');

async function auswaehlen(alle) {
  const optionalServices = [LEICA, BOSCH, ...HAEUFIG];
  return navigator.bluetooth.requestDevice(alle ? { acceptAllDevices: true, optionalServices } : { filters: [{ services: [LEICA] }, { services: [BOSCH] }, ...NAMEN.map(namePrefix => ({ namePrefix }))], optionalServices });
}
// Liefert { name, bekannt }. Bei einem fremden Gerät zusätzlich erkunden() und trennen().
async function verbinden(dev, aufWert, aufTrennung) {
  const gatt = await dev.gatt.connect(), name = dev.name || 'ohne Namen';
  let dienste = []; try { dienste = await gatt.getPrimaryServices(); } catch (e) { if (e.name !== 'NotFoundError') { gatt.disconnect(); throw e; } }
  const s = dienste.find(x => x.uuid === LEICA || x.uuid === BOSCH);
  if (!s) return { name, bekannt: false, trennen: () => gatt.disconnect(), erkunden: aufZeile => erkunden(dienste, aufZeile) };
  const lesen = s.uuid === LEICA ? leica : bosch;
  const c = await s.getCharacteristic(s.uuid === LEICA ? LEICA_WERT : BOSCH_WERT);
  c.addEventListener('characteristicvaluechanged', e => { const v = lesen(e.target.value); if (v > 0) aufWert(v); });
  await c.startNotifications();
  if (s.uuid === BOSCH) await c.writeValueWithResponse(new Uint8Array([0xc0, 0x55, 0x02, 0x01, 0x00, 0x1a]));
  dev.addEventListener('gattserverdisconnected', aufTrennung, { once: true });
  return { name, bekannt: true };
}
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
window.Geraet = { auswaehlen, verbinden, leica, bosch };
}
