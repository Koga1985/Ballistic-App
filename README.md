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
  next to its own answer.
- **Truing:** **True MV** (from a mid-range entry) and **True BC** (from a
  far entry, under about 1600 fps) adjust the load so the calculator
  matches confirmed hits; the DOPE screen highlights which to use, keeps a
  truing history and can undo the last change. **Turret tracking** from a
  tall-target test (calculator on the rifle screen) corrects every dial
  value for a scope that moves more or less than it says.
- **Spotting corrections:** enter where a miss hit (MIL, MOA or inches,
  high/low, left/right) to get the corrected dial and wind hold, the wind
  speed that explains the miss (one tap to use it), and a prefilled DOPE
  entry.
- **Wind by distance:** separate wind near you, in the middle and at the
  target, each a third of the way.
- **Judging the wind:** field cues (smoke, leaves, trees, mirage) and the
  flag-angle rule, with one tap to set the speed.
- **Map ranging:** your GPS position and a tap on the target give the
  line-of-sight range, true direction and up/down angle (terrain heights
  from Open-Meteo's 90 m model). Use it for the shot or save it as a
  target. Topo or street maps, plus USGS satellite, satellite + topo and
  USGS topo for the US (public domain). **Range rings** around you, with
  your load's ethical range ring for hunters (needs a minimum velocity or
  energy on the load). **Offline maps:** save the area on screen (USGS maps
  only; OpenStreetMap's rules don't allow it), up to 3000 tiles down to
  full detail, and it shows with no signal. Settings → Backup shows their
  size, and warns if Chrome hasn't protected the app's storage. **Follow
  me** keeps your position, the rings and the range to the target up to
  date as you walk; it keeps trying through GPS dropouts and stops when you
  leave the map.
- **Hunt log:** each hunt with species, what happened (kill, hit not
  recovered, miss, seen), where the animal was and where you shot from
  (GPS, or the map's target and position), range, rifle and load, and notes.
  Shown on the map; exported as GPX for other map apps. Locations stay on
  the phone and in backups, never in a shared rifle.
- **Load development:** ladder and seating-depth tests per rifle: speeds
  (paste or chronograph file) and group size per step, a velocity chart,
  the flattest stretch (likely node), lowest SD and smallest group.
- **Share a rifle:** a QR code or link carrying the rifle, scope and
  loads (and DOPE if you choose) straight to a friend's app, or a small
  file. Nothing goes through a server.
- **Saved targets:** save the range, angle and direction of each target,
  grouped by match stage or hunting spot. The Shoot tab lists them with
  each one's dial and wind hold; tap one to load it.
- **Live conditions:** one tap gets your GPS position and the current
  temperature, station pressure, humidity and wind from
  [Open-Meteo](https://open-meteo.com/) (free, no key). Edit any value with
  your own readings (Kestrel, the phone's barometer).
- **Firing solution:** elevation and windage in your turret units and in
  clicks, reticle holds, wind per 1 mph, velocity, energy, time of flight,
  density altitude, and a warning for transonic range.
- **Past the turret:** when a shot needs more elevation than the scope's
  travel (set it on the rifle), the Shoot tab, Talk and the range cards say
  *dial to the top, then hold the rest*: "6.0+2.3" on a card means dial 6.0
  and hold 2.3 more in the reticle.
- **Cold-bore correction:** after a cold-bore shot, enter where it landed.
  Once two are recorded, the app shifts the first shot of each day by their
  average (last 10 at most). Getting better → Cold-bore record turns it off.
- **Ammo temperature:** enter it under Conditions when the rounds are warmer
  or colder than the air (left in the sun, in a pocket). The muzzle velocity
  follows it for loads with a powder temperature sensitivity; it clears
  itself after 12 hours.
- **Bullet library (offline):** search ("6.5 147", "308 175 gold medal")
  and tap to fill in the bullet, weight, diameter and BC, plus the box
  velocity for factory ammo. About 150 factory loads in 24 calibers, with
  one-tap shortcuts: 22 LR, 17 HMR, 10mm, 5.56/.223 (and 223 Wylde),
  300 BLK (supersonic and subsonic), 22 ARC, 338 ARC, 6mm ARC, 7.62x39,
  224 Valkyrie, 6.5 Grendel, 6.8 SPC, 350 Legend, 400 Legend,
  450 Bushmaster, 458 SOCOM, .308, 6.5 Creedmoor, .243, 22 Creedmoor,
  8.6 BLK, .270 and 30-06. Hornady, Berger, Sierra and Barnes bullets and
  factory loads from Hornady, Federal, CCI, Winchester, Barnes, Sierra,
  SIG Sauer, Underwood, Gorilla, Fort Scott, Steinel, Browning, Magtech and
  Sellier & Bellot, from the
  makers' published figures. Search by the item number on the box (81489,
  SB308G, P308TA1...). Where a maker doesn't state its test barrel the
  card says so. Rimfire and 10mm velocities vary a lot by gun (10mm box
  numbers are from a 5 in pistol barrel), so the app doesn't estimate them
  for your barrel length: chronograph your velocity. Range cards for 22 LR
  and 10mm default to 25–200 yd, 17 HMR to 25–300 yd. The load library
  shows your rifle's caliber buttons first, with the rest under
  *More calibers*.
- **Wind brackets:** holds at several wind speeds (Settings, default
  5/10/15 mph) under the solution and as range card columns.
- **Phone level:** tap *Level* with the phone screen-up along the barrel to
  fill in the uphill/downhill angle.
- **Range card:** a DOPE table for any span and step, printable to PDF.
- **Small DOPE cards:** print real-size cards for a scope cap, the stock,
  a wrist coach or an index card, for today's conditions or with columns for
  density altitudes 0 / 2,500 / 5,000 / 7,500 ft. Print at 100% scale.
- **Reticle picture:** what you see in the scope, with the target in the
  middle and the reticle moved by the hold, so the crosshair sits where you
  point it (right of the target for a right hold), plus the hold in words:
  wind (and lead) only when you dial elevation, or everything held.
- **Moving targets:** lead from target speed and time of flight, combined
  with the wind hold.
- **Hunting:** per-load vital zone and minimum velocity / energy. The Card
  tab shows point-blank range (with your zero and the best zero) and your
  maximum ethical range; range card rows past it are struck through, and
  the Shoot tab warns.
- **Chronograph sessions:** import a CSV export (Garmin Xero, LabRadar,
  others) or paste speeds; average, SD and ES; set the muzzle velocity from
  a session, and get temperature sensitivity from sessions on days at
  least 15 °F apart.
- **Rifle log:** round count, rounds since cleaning, barrel-life gauge,
  cold-bore and zero notes.
- **Setups that move the point of impact** (suppressor on/off...): enter the
  shift at 100 yd and pick the setup on the Shoot tab; holds and saved DOPE
  account for it. A setup can also take a **velocity change** (fps, from a
  chronograph string with the can on): the Shoot tab uses it, and truing
  from DOPE shot with that setup takes it back out, so the load keeps its
  own velocity.
- **Suppressor library:** about 37 cans, rimfire to big bore. Pick one for
  a setup (SilencerCo, SureFire, Dead Air, Thunder Beast, HUXWRX, Rugged,
  Q, Silencer Central, CGS, Gemtech, AB Suppressor) to fill
  in its length, weight, caliber rating and mount, from the makers'
  published specs (sources in `js/suppressors.js`). It warns when the
  rifle's bullets are too wide for the can. It doesn't change a hold:
  impact shift and velocity change differ on every rifle, so you measure
  them.
- **Setups everywhere they matter:** range cards, card images, small DOPE
  cards and stage cards print the setup they were worked out for ("Setup:
  Nomad-Ti on (+25 fps)" or "As zeroed"). Recorded shots save the setup,
  and Getting better can show all shots, as-zeroed shots or one setup.
  Point-blank and ethical range use the setup's velocity. The rifle
  checkup flags a suppressor setup with no measured impact shift or
  velocity change, and a can too small for the caliber.
  Saved DOPE belongs to the setup it was shot with: the range card's DOPE
  column and the Shoot tab show DOPE from the setup picked now; DOPE from
  the other setup appears grey with its name ("1.7 (Nomad-Ti on)").
- **Hit probability:** enter the target size and how far off your wind
  call, range, group size and velocity spread can be; get the chance of a
  first-round hit, the biggest cause of misses, and the ranges for 80% and
  50% hits. An estimate that treats each error as random.
- **Stage card:** print a stage or hunting spot from your saved targets:
  range, angle, elevation to dial, wind hold now and for an extra 5 mph.
- **Range-session log:** tap Hit or Miss after each shot, and after a miss
  tap where it went (High, Low, Left, Right). First-round and overall hit
  rates by 100 yd band, the cold-bore record, and one tap to add the shots
  to the rifle log.
- **Getting better** (on the rifle page, and from Record the shot): your
  first-round hit rate by range day and by distance (with how it compares
  with before your last 3 range days), whether your misses go left/right
  (wind) or high/low (elevation), and **Practice next**: plain advice from
  your own record, such as "your misses go high at 600: true your DOPE",
  the distance where your hits drop off, and the range your record backs up
  for one shot. Advice starts once 10 first-round shots are recorded, and
  can be shown for one load or all of them. Below that: the hit-rate
  details, the cold-bore record, and your last 10 shots (**Show all** for
  the rest).
- **Ammo inventory:** rounds on hand per load, lots with lot numbers, a
  low-ammo warning, rounds taken off when logged, and chronograph averages
  per lot.
- **Sunrise, sunset and legal shooting light** for your GPS spot, worked
  out on the phone (no signal). Set your state's rule in Settings.
- **Kestrel import:** load a CSV exported from the Kestrel LiNK app; the
  newest reading fills temperature, station pressure, humidity and wind.
- **Several scopes per rifle:** each keeps its own sight height, zero,
  turrets and tracking. Switch on the Shoot tab; DOPE records the scope it
  was shot with.
- **Trigger view:** a stripped-down Shoot screen with the range, wind,
  dial and hold in big type, wind brackets, the stage's targets and
  Hit / Miss. Tap *Trigger view* on the Shoot tab; *Full view* goes back.
  A link like `#shoot/600` opens the app at that range.
- **Talk:** tap *Talk* and say a range ("six hundred", "six fifty wind ten
  from nine o'clock") or a saved target's name. The app repeats the range
  it heard, then reads the dial and the hold. *Read* reads the current
  solution aloud. Speech recognition is Chrome's and usually needs signal.
- **True from all entries:** fits muzzle velocity and BC together to every
  confirmed DOPE entry you tick, shows how far each entry is from the
  curve before and after, and flags entries that don't agree. One undo
  puts both back.
- **BC by speed band:** enter the G1 BCs Sierra publishes for each speed
  range; the Sierra MatchKings in the library fill them in. The bands
  scale with the load's BC, so truing still works.
- **Aerodynamic jump:** a crosswind moves impact up or down a little (Litz's
  formula). Included in the elevation; switch off under the Shot card.
- **Spin drift and aero jump without bullet length:** the app doesn't ask
  for bullet length. It uses figures typical of a bullet in the right
  twist (stability factor 1.5). Against a reference solver that measures
  stability, spin drift at 1,000 yd differs by about 0.5 in.
- **Stage timer:** random-delay start beep, par-time beep, Hit / Miss with
  a time for each shot, moves to the next target on a hit, and keeps
  your runs per stage with the best time.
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

## First open: safety note and what you shoot

The first screen starts with a short safety note: the numbers are
calculations from what you enter, so confirm your holds on paper before you
shoot game or at distance. It then asks what you shoot mostly, and puts
those tools first; everything else stays under **More tools** on the Shoot
tab. Change it in Settings → **What you shoot**, which also links back to
the safety note.

**Try it with sample data** adds a sample rifle and starts a 4-step
walkthrough on the Shoot tab: pick a rifle and load, get the weather, read
the hold, record the shot. Each step outlines its part of the screen. It
shows once; **Skip** ends it, and Settings → What you shoot → **Show the
walkthrough again** replays it.

| | Up front | Under More tools |
|---|---|---|
| **Hunting** | Moving-target lead, legal shooting light, point-blank and ethical range first on the Card tab | Recording shots, saved targets, stage timer |
| **PRS and matches** | Stage timer button, recording shots and hit rates, saved targets and stages | Moving target; hunting card only for loads with hunting limits |
| **Range and practice** | Recording shots, saved targets | Moving target, stage timer |
| **Everything** | All of it, as before | |

## Setting up a rifle

The first time you open the app it offers **Set up my rifle** (a short
checklist: rifle and scope, load from the library, check the zero, weather)
or **Try it with sample data** (a made-up 6.5 Creedmoor you can remove from
the Rifles tab). After setup the Shoot tab opens in **Trigger view**.

1. **Rifles → Add a rifle.** Under *Optic*, search the **scope library**
   (about 70 scopes, LPVOs and red dots: e.g. "tango dmr",
   "nightforce 5-25 mil", "lpvo", "red dot", "eotech") to fill in the turrets, click
   value, focal plane, elevation travel and tube size from the maker's
   published specs. Picking a red dot sets *Optic type* to red dot, which
   hides the turret fields and makes the sight height helper measure
   from the center of the dot window. With a red dot, or a digital day/night
   scope such as the DNT ZULUS HD (*Digital / night vision*), the Shoot tab,
   Talk, range cards and stage cards give holds as inches (cm in metric) at
   the target instead of turret clicks: "hold 6 in high, 2 in right". For a
   red dot the app also draws your dot and ring with the aim point, and says
   the hold in dot terms where it can ("put the bottom of the ring on the
   target"). The library fills in the dot and ring size.
   **Action:** mark each rifle as a bolt gun, AR-style, other semi-auto or
   lever / single shot. On an AR the checkup warns when the sight height looks
   like a bolt gun's (ARs on a riser mount are usually 2.5–2.8 in), and the
   sight height helper measures at the barrel instead of the bolt.
   **Reticles:** picking a scope fills in its reticle (for example EBR-7C
   MRAD, PR2-MIL, MIL-XT, MSR BDC6, JM-1 BDC) and its style: plain marks,
   Christmas tree, BDC or duplex. The Shoot tab draws that style at the
   reticle's spacing (simplified, not an exact copy) and marks the hold. For
   a BDC it says which holdover mark to use; enter the marks from your
   manual's subtension chart where the maker doesn't publish them online. With a BDC
   the big number, range cards and Talk give the hold and the mark ("Hold
   6.9 MOA · shoe–#1"), not clicks. Scopes saved earlier get their reticle
   filled in when the library sells that scope with only one. BDC DOPE can be
   typed as a mark ("shoe", "#2"), and the Shoot tab and range card list the
   distance each mark matches today. **Second focal plane power:** pick the
   power you're on (1×–6× on a 1-6x) and every reticle hold, BDC mark and
   wind hold is converted for it; dialing is unchanged. Spotting
   corrections, DOPE you enter by hand ("hold used: 8 in high") and where
   missed or cold-bore shots landed work in inches too.
   **Handload recipes** (Rifles tab): bullet, powder, charge, primer, brass,
   trim length, COAL and CBTO, with the velocity, SD, ES and group each one
   gave. Copy a recipe to start the next test, and make a load from it in a
   rifle: the load stays linked to its recipe. The app never suggests or
   checks a charge; start from a current load manual. For a scope that isn't listed, type its name and tap
   **Look up specs**: it opens a web search for the spec sheet. The
   **Sight height helper** works it out from two measurements and the tube
   size. Sight height is from the center of the bore
   to the center of the scope (often 1.5–2.0 in). Twist is the number in
   "1:8" (8).
2. Then **Add load.** You need the bullet weight, a **ballistic
   coefficient** and a **muzzle velocity**. Use the G7 BC if the maker
   gives one: it tracks modern boat-tail bullets much better than G1.
   Measure the muzzle velocity in your rifle with a chronograph; the box
   number is usually from a longer test barrel.
3. Add more loads to the same rifle for each bullet weight you shoot. Each
   keeps its own DOPE.

**Caliber matters.** Set the rifle's caliber (e.g. "5.56 NATO", "350
Legend") and its barrel length:

- The library opens on factory loads for that caliber, and searches list
  them first. Anything that doesn't fit is tagged *not your caliber*.
- **Add factory loads** on the rifle page lets you tick several boxes and
  add them together.
- A load whose bullet diameter doesn't match the caliber gets a warning on
  the Shoot screen and a *wrong caliber?* tag.
- **Barrel length:** box velocities come from the maker's test barrel
  (often 24 in). When the maker states it, the app estimates the velocity
  for your barrel at a typical rate for the cartridge (about 30 fps per
  inch for 5.56 and magnums, 25 for 308 and 6.5 Creedmoor, 20 for 300 BLK
  and 350 Legend). Subsonic loads and boxes with no stated test barrel are
  left at the box number.
- Until a load is chronographed or trued, the Shoot screen shows
  **Velocity not confirmed**. It clears when you use a chronograph session
  as the velocity, true the load, or tap **It's measured**. Loads saved
  before this was added show it too until you do one of those.

**Range card span** is kept for each load. A new load gets one that suits
it: 25–300 yd for subsonic, otherwise out to where the bullet slows to
about 1,100 fps. Change it and the load keeps yours (**Use the suggested
span** goes back).

**Rifle checkup** (top of the Rifles tab, and Settings) lists what's missing
or worth a look for every rifle and load: caliber, barrel length, sight
height still at the default, scope travel, velocity not confirmed, wrong
bullet diameter, no DOPE. Tap an
item to jump to the field; **It's fine** hides a *Check* or *Optional* item.

**Zeroed with another load** (Edit load): for a load you shoot without
re-zeroing, e.g. 300 BLK subsonic on the supersonic zero. The app keeps the
zero load's bore angle and flies this load from it, plus the impact you
measure at 100 yd on that zero (enter it: loads rarely hit the same spot).
Truing from DOPE takes it into account.

**Learned barrel loss:** once factory loads in a rifle are chronographed
(and their box test barrel is known), the rifle page shows how many fps per
inch your barrel loses against the box and offers to re-estimate the other
estimated loads. New factory loads use that rate too.

**Compare loads** (Card tab): two loads side by side (elevation, 10 mph
wind, velocity, energy) in today's conditions.

**Zero crossings** (Card tab): the bullet crosses the line of sight twice,
so a 50 yd AR zero comes back through it near 200 yd. The card shows both
distances for the load and lets you make the other one the load's zero.

The Rifles tab lists each rifle with its load in use and round count. Tap a
rifle for its page: specs, its loads (DOPE, chronograph, ammo, edit), and
its log, hit rates, load development, scopes and sharing.

Tap any **?** for a short explanation of a term (DOPE, station pressure,
G1 vs G7, focal plane …). **Settings → Help** has all of them and a
step-by-step guide to truing a rifle.

## Using it at the range

**Trigger view** has just the range, wind, dial and hold in big type, with
a rifle/load switcher. **Full view** has everything else; the cards you use
less (hit probability, spotting, map, timer) are under **More tools**, and
the app remembers which cards you leave open. The screen stays on while
the Shoot tab or the stage timer is open (Settings to turn it off).

Long-press the home-screen icon for shortcuts: Trigger view, Talk, Stage
timer and Range card. **Card → Share as image** sends the range card as a
picture.

Each load (bullet weight) keeps its own DOPE and range card. **Card → Every
load** shows a range card for each load of the rifle, each with its own
distances, and prints one load per page; **Small DOPE card → A card for
every load** does the same for the small cards.

Deleting anything shows **Undo** for a few seconds instead of asking first.

**Settings → Field test** is a checklist of the features only your phone
can prove (compass, level, Talk, sharing, offline, printing...). Mark each
one, and **Copy report** gives a text with anything that failed.

1. **Shoot** tab: pick the rifle and load, tap **Get weather here**.
2. Enter the range, wind speed and the clock direction the wind comes
   from (or set the shot direction and tap *Use it* to take the weather
   wind).
3. Dial the elevation, hold or dial the wind.
4. After confirmed hits, tap **Save to DOPE** and correct the elevation
   to what actually hit.
5. With confirmed entries, use **True MV** on a mid-range one, then
   **True BC** on a far one, so the calculator matches your rifle.

Weather comes from a forecast model for your area, and wind measured
10 m up is often stronger than the wind along your bullet's path. The
calculator is a starting point: confirm your DOPE before you rely on it.

## Keeping your data safe

Rifles, loads and DOPE are stored on the phone, in this app's storage.

- **Protected storage:** the app asks Chrome to protect its storage so it is
  not cleared when the phone runs low on space. Installed apps usually get
  this; Settings → Backup says whether it was granted.
- **Backups:** Settings → **Back up (share)** opens Android's share menu,
  so you can send the backup file to Google Drive, Gmail, Files or any
  other app. **Save file** puts it in Downloads. A banner on the main
  screens reminds you to back up right after you save DOPE, save a
  chronograph session, use one as the velocity or true a load, and
  otherwise when you have changes that are not backed up and no backup in
  the last week.
- **Restoring:** **Restore from file** reads a backup and lets you
  **Merge** (add the rifles, loads and DOPE entries the phone does not
  have, keep everything already there) or **Replace all**. Use it to move
  to a new phone.
- **Restore points:** the app keeps up to 15 earlier versions on the
  phone: one a day while you make changes, and one before every delete,
  restore, merge or muzzle velocity change. Settings → Restore points puts
  one back. They live on the phone, so they protect against mistakes, not
  against losing the phone: that is what backups are for. Restore points
  leave out recorded shots (they pile up fastest); restoring one keeps the
  shots you have now.
- **Storage space:** Chrome gives the app about 5 MB. Settings → Backup
  shows how much is used. Past 80% a banner warns you; if the phone is
  full, the app drops older restore points to make room, and if a change
  still can't be saved it says so plainly and keeps warning until it can.
  Past half full, Settings offers to delete restore points or recorded
  shots older than a year (back up first).
- **Export all DOPE as CSV** for a spreadsheet or to print.

Uninstalling the app or clearing Chrome's data for the site deletes
everything on the phone, restore points included. Keep a backup off the
phone.

## Privacy

No account, no tracking, no ads. Rifles, loads, DOPE, shots and notes are
stored only on the phone. What leaves it, and only when you use it:

- **Get weather here** sends the phone's GPS position to
  [Open-Meteo](https://open-meteo.com) for the weather and ground elevation.
- **Map** loads map pictures from OpenStreetMap or OpenTopoMap.
- **Talk** uses Chrome's speech recognition, which usually sends the audio
  to Google to turn it into text (unless the phone recognizes speech offline).
- **Backups and shared rifles** go only where you send them; a shared
  rifle's link carries it after the `#`, which the website never receives.
- **Look up links** open a page in the browser when tapped.

The app is served by GitHub Pages. Settings → **Privacy** says the same in
the app, and the safety note links to it.

## Sharing the app

Settings → **Share this app** shows a QR code of the app's address to scan
with another phone's camera, with **Copy link** and **Share**, and the
install steps for Android and iPhone.

## Offline

After the first visit the whole app is stored on the phone and opens with
no signal (an **Offline** badge shows in the corner). Everything works
offline except fetching weather: *Get weather here* still fills in your
latitude from GPS, and you enter temperature, pressure and wind by hand.
The conditions card says how old the last weather is.

Updates arrive the next time the app opens with signal, and are used from
the launch after that.

## Development

Plain HTML, CSS and JavaScript modules: no build step, no dependencies.

```bash
npm test          # solver, storage, library, feature and offline-list tests (Node 22+)
npm run e2e       # browser tests: clicks through the app in a phone-sized Chromium
npm start         # serves the app at http://localhost:8080
```

`npm run e2e` needs Playwright (`npm install --no-save playwright@1.63.0 &&
npx playwright install chromium`). Each `tests/e2e/NN-*.cjs` script drives
one area; `npm run e2e -- 15` runs the ones whose name contains "15".
Screenshots go to the system temp folder (`ballistic-e2e`). GitHub runs
both suites on every push.

The solver (`js/solver.js`) is a point-mass model integrated with RK4 over
the standard G1/G7 drag tables. Its drop, velocity, wind drift and spin
drift are checked against the open-source
[py_ballisticcalc](https://github.com/o-murphy/py-ballisticcalc) library
in `tests/solver.test.js`.

The screens are split by area: `js/app.js` (routing and events),
`ui-core.js` (shared state, units, the solution), `ui-shoot.js`,
`ui-cards.js`, `ui-rifles.js`, `ui-map.js` and `ui-settings.js`.

When you change any file the service worker caches, bump `VERSION` in
`sw.js` and `APP_VERSION` in `js/version.js` so installed copies pick up the
update. `index.html` preloads every module so they download together. `tests/offline.test.js`
fails if a JavaScript file is missing from its list.

## Third-party code

`vendor/` holds Leaflet 1.9.4 (BSD 2-Clause) for the map and QR Code
Generator 1.4.4 by Kazuhiko Arase (MIT) for share codes; see
`vendor/README.md`. Map tiles: © OpenStreetMap contributors, OpenTopoMap
(CC-BY-SA).
