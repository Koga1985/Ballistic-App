# Ballistic App

A ballistic calculator for your phone. It installs to the Android home
screen like an app, works offline, and keeps everything on the phone.

- **Rifle profiles:** make, model, caliber, barrel, twist, sight height,
  zero, and the scope (MIL or MOA turrets, click value, reticle units,
  first or second focal plane, elevation travel).
- **Loads per rifle:** each bullet weight / load is its own profile with
  BC (G1 or G7), muzzle velocity, powder temperature sensitivity, bullet
  length and its own zero.
- **DOPE per rifle per load:** save what you actually dialed at each
  range, with the day's conditions. The calculator shows your saved DOPE
  next to its own answer, and **True MV** adjusts the load's muzzle
  velocity so the calculator matches confirmed hits.
- **Live conditions:** one tap gets your GPS position and the current
  temperature, station pressure, humidity and wind from
  [Open-Meteo](https://open-meteo.com/) (free, no key). Edit any value with
  your own readings (Kestrel, the phone's barometer).
- **Firing solution:** elevation and windage in your turret units and in
  clicks, reticle holds, wind per 1 mph, velocity, energy, time of flight,
  density altitude, and warnings for transonic range, marginal stability
  and running out of scope travel.
- **Range card:** a DOPE table for any span and step, printable to PDF.
- Spin drift (Litz), Coriolis, uphill/downhill angle, wind by clock face,
  shot direction from the phone's compass, and a red night mode.

## Install it on your Android phone

The phone needs to load the app from an https address once; after that it
runs offline.

1. In this repository on GitHub: **Settings → Pages → Source: GitHub
   Actions**. The *Deploy to GitHub Pages* workflow then publishes the app
   on every push to `main`, at
   `https://<your-user>.github.io/<repo>/`.
   (GitHub Pages on a **private** repository needs a paid GitHub plan.
   Otherwise make the repository public, or host the files on any static
   host such as Netlify or Cloudflare Pages: there is no build step, just
   upload the folder.)
2. Open that address in **Chrome** on the phone.
3. Chrome menu (⋮) → **Add to Home screen** → **Install**.
4. Allow location when you first tap *Get weather here*.

## Setting up a rifle

1. **Rifles → Add a rifle.** Sight height is from the center of the bore
   to the center of the scope (often 1.5–2.0 in). Twist is the number in
   "1:8" (8).
2. Then **Add load.** You need the bullet weight, a **ballistic
   coefficient** and a **muzzle velocity**. Use the G7 BC if the maker
   gives one: it tracks modern boat-tail bullets much better than G1.
   Measure the muzzle velocity in your rifle with a chronograph; the box
   number is usually from a longer test barrel. Bullet length is needed for
   spin drift and the stability check.
3. Add more loads to the same rifle for each bullet weight you shoot. Each
   keeps its own DOPE.

## Using it at the range

1. **Shoot** tab: pick the rifle and load, tap **Get weather here**.
2. Enter the range, wind speed and the clock direction the wind comes
   from (or set the shot direction and tap *Use it* to take the weather
   wind).
3. Dial the elevation, hold or dial the wind.
4. After confirmed hits, tap **Save to DOPE** and correct the elevation
   to what actually hit.
5. Once you have a confirmed long-range entry, use **True MV** on it so the
   calculator matches your rifle.

Weather comes from a forecast model for your area, and wind measured
10 m up is often stronger than the wind along your bullet's path. The
calculator is a starting point: confirm your DOPE before you rely on it.

## Backups

Rifles, loads and DOPE live in the phone's browser storage for this app.
**Settings → Export backup** saves a JSON file; **Import backup** restores
it (on the same or a new phone). Uninstalling the app or clearing Chrome's
site data deletes them, so export now and then.

## Development

Plain HTML, CSS and JavaScript modules: no build step, no dependencies.

```bash
npm test          # solver, atmosphere, storage and weather tests (Node 22+)
npm start         # serves the app at http://localhost:8080
```

The solver (`js/solver.js`) is a point-mass model integrated with RK4 over
the standard G1/G7 drag tables. Its drop, velocity, wind drift and spin
drift are checked against the open-source
[py_ballisticcalc](https://github.com/o-murphy/py-ballisticcalc) library
in `tests/solver.test.js`.

When you change any file the service worker caches, bump `VERSION` in
`sw.js` so installed copies pick up the update.
