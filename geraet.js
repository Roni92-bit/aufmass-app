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
async function verbinden(aufWert, aufTrennung) {
  const dev = await navigator.bluetooth.requestDevice({ filters: [{ services: [LEICA] }, { services: [BOSCH] }, { namePrefix: 'DISTO' }, { namePrefix: 'Bosch GLM' }], optionalServices: [LEICA, BOSCH] });
  dev.addEventListener('gattserverdisconnected', aufTrennung);
  const gatt = await dev.gatt.connect(), dienste = await gatt.getPrimaryServices();
  const s = dienste.find(x => x.uuid === LEICA || x.uuid === BOSCH);
  if (!s) { gatt.disconnect(); throw new Error('Dieses Modell wird noch nicht unterstützt.'); }
  const lesen = s.uuid === LEICA ? leica : bosch;
  const c = await s.getCharacteristic(s.uuid === LEICA ? LEICA_WERT : BOSCH_WERT);
  c.addEventListener('characteristicvaluechanged', e => { const v = lesen(e.target.value); if (v > 0) aufWert(v); });
  await c.startNotifications();
  if (s.uuid === BOSCH) await c.writeValueWithResponse(new Uint8Array([0xc0, 0x55, 0x02, 0x01, 0x00, 0x1a]));
  return dev.name || 'Entfernungsmesser';
}
window.Geraet = { verbinden, leica, bosch };
}
