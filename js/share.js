// Share one rifle (with its loads, and optionally its DOPE) with another
// phone: as a link that fits in a QR code, or as a small backup file.
// The link carries the data itself (compressed), so nothing goes through
// a server.

const PREFIX = 'share/';

/** The rifle as it is shared: no log, load tests, chrono sessions, truing history or ammo count. */
export function sharedGun(gun, { includeDope = false } = {}) {
  const g = structuredClone(gun);
  delete g.log;
  delete g.loadDev;
  delete g.shots;
  delete g.altScopes;
  delete g.roundsBeforeLog;
  g.activeShift = null;
  g.loads = g.loads.map((l) => {
    const out = { ...l };
    delete out.chrono;
    delete out.truing;
    delete out.ammo;
    out.dope = includeDope ? l.dope.map((d) => ({ ...d })) : [];
    return out;
  });
  // Empty values only make the link longer.
  const prune = (o) => {
    for (const [k, v] of Object.entries(o)) {
      if (v === '' || v === null || v === undefined) delete o[k];
      else if (v && typeof v === 'object' && !Array.isArray(v)) prune(v);
    }
    return o;
  };
  prune(g);
  g.loads.forEach(prune);
  return g;
}

async function pipe(bytes, stream) {
  const out = new Response(new Blob([bytes]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}

const toB64Url = (bytes) => {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const fromB64Url = (str) => {
  const s = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

/** Compressed, URL-safe code for a rifle. */
export async function encodeGun(gun, opts) {
  const json = JSON.stringify({ app: 'ballistic-app', kind: 'rifle', v: 1, gun: sharedGun(gun, opts) });
  return toB64Url(await pipe(new TextEncoder().encode(json), new CompressionStream('deflate-raw')));
}

/** The rifle from a code, or an error a person can read. */
export async function decodeGun(code) {
  let data;
  try {
    const bytes = await pipe(fromB64Url(code), new DecompressionStream('deflate-raw'));
    data = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new Error('This share link is damaged or incomplete. Ask for it again.');
  }
  if (data?.app !== 'ballistic-app' || data.kind !== 'rifle' || !data.gun || !Array.isArray(data.gun.loads)) {
    throw new Error('This is not a Ballistic App rifle.');
  }
  return data.gun;
}

export function shareUrl(base, code) {
  return `${base}#${PREFIX}${code}`;
}

/** A backup file holding just this rifle: Settings -> Restore -> Merge reads it. */
export function gunFileJson(gun, opts) {
  return JSON.stringify({ app: 'ballistic-app', version: 1, guns: [sharedGun(gun, opts)], exportedAt: new Date().toISOString() }, null, 2);
}

// Byte-mode capacity of the largest QR code at low error correction. Phone
// cameras read codes near this size poorly, so the app asks for less.
export const QR_COMFORTABLE = 1800;
export const QR_MAX = 2953;
