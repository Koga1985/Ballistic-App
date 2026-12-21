// Kestrel weather meters: read a CSV exported from the Kestrel LiNK app
// (or Kestrel's desktop software) and turn its newest reading into
// conditions. Built from the layout those apps write: a header row with
// "Temperature", "Station Pressure" and so on, often a units row under it,
// then one row per logged reading.

import { splitLine, toNumber } from './chrono.js';
import { cToF, hPaToInHg } from './units.js';

const FIELDS = {
  temp: /^temp(erature)?\b(?!.*(wet|bulb|globe|dew|chill|heat))/i,
  humidity: /relative humidity|^rh\b|^humidity/i,
  station: /station pressure|^stn\.? ?press/i,
  baro: /baro(metric)? pressure|^pressure\b/i,
  altitude: /^altitude/i,
  wind: /^wind speed|^windspeed|^wind\b(?!.*(chill|dir))/i,
  dirTrue: /true direction|direction.*true|heading.*true|compass.*true/i,
  dirMag: /magnetic direction|direction.*mag|compass.*mag|^direction|^heading/i,
  time: /date|time/i,
};

const unitOf = (s) => {
  const t = String(s || '').toLowerCase();
  if (/°c|\bc\b|celsius|deg c/.test(t)) return 'C';
  if (/°f|\bf\b|fahrenheit|deg f/.test(t)) return 'F';
  if (/inhg|in hg|in\.hg/.test(t)) return 'inHg';
  if (/hpa|mbar|\bmb\b/.test(t)) return 'hPa';
  if (/psi/.test(t)) return 'psi';
  if (/km\/h|kph|kmh/.test(t)) return 'km/h';
  if (/m\/s|mps/.test(t)) return 'm/s';
  if (/kn|kt|knot/.test(t)) return 'kt';
  if (/mph/.test(t)) return 'mph';
  if (/ft|feet/.test(t)) return 'ft';
  if (/\bm\b|meter|metre/.test(t)) return 'm';
  return '';
};

/**
 * Newest reading from a Kestrel export, in the app's units:
 * { tempF, pressureInHg, humidity, windMph, windFromDeg, at, rows } (fields it
 * could not find are left out). Throws a plain-language error otherwise.
 */
export function parseKestrel(text) {
  const lines = String(text || '')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((l) => l.trim());
  let hi = -1;
  let delim = ',';
  for (let i = 0; i < Math.min(lines.length, 40); i++) {
    for (const d of [',', ';', '\t']) {
      const cells = splitLine(lines[i], d);
      if (cells.length > 2 && cells.some((c) => FIELDS.temp.test(c)) && cells.some((c) => /pressure|humidity|wind/i.test(c))) {
        hi = i;
        delim = d;
        break;
      }
    }
    if (hi >= 0) break;
  }
  if (hi < 0) throw new Error('This does not look like a Kestrel export: no Temperature / Pressure header found.');
  const header = splitLine(lines[hi], delim);
  // Units: in the header ("Temperature (°F)") or in a row under it.
  let units = header.map(unitOf);
  let start = hi + 1;
  const next = lines[start] ? splitLine(lines[start], delim) : [];
  if (next.length && next.filter((c) => Number.isFinite(toNumber(c))).length === 0) {
    units = header.map((h, i) => unitOf(next[i]) || unitOf(h));
    start++;
  }
  const col = (re) => header.findIndex((h) => re.test(h.replace(/\(.*\)/, '').trim()));
  const idx = {
    temp: col(FIELDS.temp),
    humidity: col(FIELDS.humidity),
    station: col(FIELDS.station),
    baro: col(FIELDS.baro),
    wind: col(FIELDS.wind),
    dirTrue: col(FIELDS.dirTrue),
    dirMag: col(FIELDS.dirMag),
    time: col(FIELDS.time),
  };
  const rows = lines
    .slice(start)
    .map((l) => splitLine(l, delim))
    .filter((r) => idx.temp >= 0 && Number.isFinite(toNumber(r[idx.temp])));
  if (!rows.length) throw new Error('The Kestrel file has no readings in it.');
  const r = rows[rows.length - 1];
  const val = (k) => (idx[k] >= 0 ? toNumber(r[idx[k]]) : NaN);
  const out = { rows: rows.length };

  const t = val('temp');
  if (Number.isFinite(t)) out.tempF = units[idx.temp] === 'C' ? cToF(t) : t;
  const h = val('humidity');
  if (Number.isFinite(h)) out.humidity = h;
  // Station pressure is what the bullet flies through. Barometric pressure
  // on a Kestrel is corrected to sea level, so it is used only if there is
  // no station pressure, and the app says so.
  let pk = 'station';
  let p = val('station');
  if (!Number.isFinite(p)) {
    pk = 'baro';
    p = val('baro');
    out.pressureIsSeaLevel = Number.isFinite(p);
  }
  if (Number.isFinite(p)) {
    const u = units[idx[pk]] || (p > 200 ? 'hPa' : p < 20 ? 'psi' : 'inHg');
    out.pressureInHg = u === 'hPa' ? hPaToInHg(p) : u === 'psi' ? p * 2.03602 : p;
  }
  const w = val('wind');
  if (Number.isFinite(w)) {
    const u = units[idx.wind] || 'mph';
    out.windMph = u === 'km/h' ? w / 1.609344 : u === 'm/s' ? w / 0.44704 : u === 'kt' ? w * 1.150779 : w;
  }
  // Kestrels report the direction you face into the wind (the wind comes
  // from there): the compass heading when you point the meter at the wind.
  let d = val('dirTrue');
  if (!Number.isFinite(d)) {
    d = val('dirMag');
    if (Number.isFinite(d)) out.directionIsMagnetic = true;
  }
  if (Number.isFinite(d)) out.windFromDeg = ((d % 360) + 360) % 360;
  if (idx.time >= 0 && r[idx.time]) {
    const when = parseTime(r[idx.time]);
    if (when) out.at = when.toISOString();
  }
  if (out.tempF === undefined && out.pressureInHg === undefined) throw new Error('Could not read temperature or pressure from the Kestrel file.');
  return out;
}

/** "2026-10-03 07:15:00 AM" or "2026-10-03 19:15" (the phone's local time). */
function parseTime(s) {
  const m = /^(\d{4})-(\d\d)-(\d\d)[ T](\d{1,2}):(\d\d)(?::(\d\d))?\s*([AP]M)?/i.exec(String(s).trim());
  if (!m) return null;
  let h = Number(m[4]);
  if (m[7]) h = (h % 12) + (/p/i.test(m[7]) ? 12 : 0);
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), h, Number(m[5]), Number(m[6] || 0));
  return Number.isNaN(d.getTime()) ? null : d;
}
