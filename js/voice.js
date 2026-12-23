// Voice: understand "six hundred", "600 wind 10 from 3 o'clock", "ram",
// and build the spoken answer. Speech recognition and speech output are the
// browser's (Chrome on Android uses Google's speech service, which usually
// needs signal unless offline speech is installed); this file only parses.

const ONES = {
  zero: 0,
  oh: 0,
  one: 1,
  won: 1,
  two: 2,
  to: 2,
  too: 2,
  three: 3,
  four: 4,
  for: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  ate: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
};
const TENS = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };

/** Turn spoken number words into digits: "six hundred fifty" -> "650". */
export function wordsToDigits(text) {
  const words = String(text || '')
    .toLowerCase()
    .replace(/(\d),(\d{3})/g, '$1$2')
    .replace(/[-–]/g, ' ')
    .replace(/[^a-z0-9.' ]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const out = [];
  let cur = null; // number being built
  let small = 0;
  const flush = () => {
    if (cur !== null) out.push(String(cur + small));
    cur = null;
    small = 0;
  };
  const numberish = (w, next) =>
    w in TENS ||
    w === 'hundred' ||
    w === 'thousand' ||
    (w in ONES && !['to', 'too', 'for', 'won', 'oh', 'ate'].includes(w)) ||
    (['to', 'too', 'for'].includes(w) && cur !== null && !next);
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w === 'and' && cur !== null) continue;
    if (!numberish(w, words[i + 1]) || /^\d/.test(w)) {
      flush();
      out.push(w);
      continue;
    }
    if (cur === null) cur = 0;
    if (w === 'hundred') {
      small = (small || 1) * 100;
    } else if (w === 'thousand') {
      cur += (small || 1) * 1000;
      small = 0;
    } else if (w in TENS) {
      small += TENS[w];
    } else {
      const v = ONES[w];
      if (small >= 20 && small % 10 === 0 && v < 10) small += v;
      else if (small > 0 && small < 10 && words[i] in ONES) {
        cur += small * 100;
        small = v;
      } else small += v;
    }
    // "six fifty" = 650: a digit followed by a tens word reads as hundreds.
    if (w in TENS && i > 0 && words[i - 1] in ONES && ONES[words[i - 1]] < 10) {
      const prev = ONES[words[i - 1]];
      if (small === prev + TENS[w]) {
        cur += prev * 100;
        small = TENS[w];
      }
    }
  }
  flush();
  return out.join(' ');
}

const CLOCK_WORDS = /(\d{1,2})\s*(?:o\s*'?\s*clock|oclock|o'clock)/;

/**
 * Parse a spoken command. targets: [{ id, name }].
 * Returns { rangeYd?, windMph?, windClock?, targetId?, heard } (heard is
 * the cleaned text). Range: the first number not tied to wind / clock.
 */
export function parseCommand(text, targets = []) {
  const heard = wordsToDigits(text);
  const out = { heard };
  let rest = ` ${heard} `;
  const lower = rest.toLowerCase();
  // A saved target by name (longest name first).
  const byName = [...targets].filter((t) => t.name).sort((a, b) => b.name.length - a.name.length);
  for (const t of byName) {
    const n = t.name
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, ' ')
      .trim();
    if (n && new RegExp(`(^|\\s)${n.replace(/\s+/g, '\\s+')}(\\s|$)`).test(lower.replace(/[^a-z0-9 ]/g, ' '))) {
      out.targetId = t.id;
      rest = rest.replace(new RegExp(n.replace(/\s+/g, '\\s+'), 'i'), ' ');
      break;
    }
  }
  const clock = CLOCK_WORDS.exec(rest);
  if (clock) {
    const h = Number(clock[1]);
    if (h >= 1 && h <= 12) out.windClock = h;
    rest = rest.replace(clock[0], ' ');
  }
  const wind = /wind\s+(?:is\s+|at\s+|of\s+)?(\d+(?:\.\d+)?)/.exec(rest);
  if (wind) {
    out.windMph = Number(wind[1]);
    rest = rest.replace(wind[0], ' ');
  } else {
    const mph = /(\d+(?:\.\d+)?)\s*(?:mph|miles per hour|mile an hour)/.exec(rest);
    if (mph) {
      out.windMph = Number(mph[1]);
      rest = rest.replace(mph[0], ' ');
    }
  }
  if (out.windClock === undefined) {
    const from = /(?:from|at)\s+(\d{1,2})(?!\d)/.exec(rest);
    if (from && Number(from[1]) >= 1 && Number(from[1]) <= 12 && out.windMph !== undefined) {
      out.windClock = Number(from[1]);
      rest = rest.replace(from[0], ' ');
    }
  }
  if (/\b(no wind|calm|zero wind)\b/.test(rest)) out.windMph = 0;
  const range = /(\d+(?:\.\d+)?)/.exec(rest);
  if (range) out.rangeYd = Number(range[1]);
  return out;
}

const say = (n, d) => {
  const v = Number(n.toFixed(d));
  return String(Math.abs(v));
};

/**
 * The words to speak for a solution: range first (so a mishearing is
 * caught), then elevation with clicks, then wind.
 */
export function spokenSolution({
  range,
  rangeUnit,
  units,
  elev,
  elevClicks,
  wind,
  windClicks,
  windMph,
  windClock,
  holdOnly,
  overHold,
  overUnits,
  lenHold,
  bdc,
}) {
  const d = 1;
  if (bdc) {
    // A BDC reticle: hold on the marks, no clicks.
    const uw = bdc.units === 'MIL' ? 'mils' : 'M O A';
    const p = [`${Math.round(range)} ${rangeUnit === 'm' ? 'meters' : 'yards'}`];
    if (windMph !== undefined) p.push(windMph ? `Wind ${say(windMph, 0)} from ${windClock} o'clock` : 'no wind');
    p.push(Math.abs(bdc.up) < 0.05 ? 'Hold center' : `Hold ${say(bdc.up, d)} ${uw} ${bdc.up > 0 ? 'high' : 'low'}`);
    if (bdc.phrase && Math.abs(bdc.up) >= 0.05) p.push(bdc.phrase.replace(/\.$/, ''));
    p.push(Math.abs(bdc.wind) < 0.05 ? 'No wind hold' : `Hold ${bdc.wind > 0 ? 'right' : 'left'} ${say(bdc.wind, d)} ${uw}`);
    return `${p.join('. ')}.`;
  }
  if (lenHold) {
    // A red dot or digital scope: holds as a length at the target.
    const word = lenHold.unit === 'cm' ? 'centimeters' : 'inches';
    const dd = (v) => (Math.abs(v) >= 10 ? 0 : 1);
    const p = [`${Math.round(range)} ${rangeUnit === 'm' ? 'meters' : 'yards'}`];
    if (windMph !== undefined) p.push(windMph ? `Wind ${say(windMph, 0)} from ${windClock} o'clock` : 'no wind');
    p.push(Math.abs(lenHold.up) < 0.5 ? 'Dot on, no elevation hold' : `Hold ${say(lenHold.up, dd(lenHold.up))} ${word} ${lenHold.up > 0 ? 'high' : 'low'}`);
    p.push(Math.abs(lenHold.right) < 0.5 ? 'No wind hold' : `Hold ${say(lenHold.right, dd(lenHold.right))} ${word} ${lenHold.right > 0 ? 'right' : 'left'}`);
    return `${p.join('. ')}.`;
  }
  const unitWord = units === 'MIL' ? (Math.abs(elev) === 1 ? 'mil' : 'mils') : 'M O A';
  const parts = [`${Math.round(range)} ${rangeUnit === 'm' ? 'meters' : 'yards'}`];
  if (windMph !== undefined) parts.push(windMph ? `Wind ${say(windMph, 0)} from ${windClock} o'clock` : 'no wind');
  if (overHold > 0)
    parts.push(
      `Up ${say(elev, d)} ${unitWord}, top of the turret. Then hold over ${say(overHold, d)} more ${(overUnits || units) === 'MIL' ? 'mils' : 'M O A'}`,
    );
  else parts.push(`${elev >= 0 ? 'Up' : 'Down'} ${say(elev, d)} ${unitWord}${holdOnly ? '' : `, ${elevClicks} clicks`}`);
  if (Math.abs(wind) >= 0.05)
    parts.push(`Hold ${wind > 0 ? 'right' : 'left'} ${say(wind, d)} ${units === 'MIL' ? 'mils' : 'M O A'}${holdOnly ? '' : `, ${windClicks} clicks`}`);
  else parts.push('No wind hold');
  return `${parts.join('. ')}.`;
}
