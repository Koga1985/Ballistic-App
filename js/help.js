// Built-in help: short explanations behind the "?" buttons, and the Help
// page with the same terms plus a guide to truing a rifle.

export const TERMS = {
  firstRound: {
    title: 'First-round shot',
    text: "The shot that counts in a hunt or a match: the one you get with no sighter. The app counts a shot as first-round when it is the cold-bore shot, the first of the day, or the first at a new target or a new distance (more than about 10 yd from the last). Follow-up shots at the same target don't count, because by then you've seen where the first one went. Your first-round hit rate is what you can count on for one shot.",
  },
  practiceAdvice: {
    title: 'How Practice next decides',
    text: "Only from the shots you recorded, and only once there are 10 first-round shots. If at least 4 misses are marked and twice as many went left/right as high/low, it's the wind call; the other way round, it's elevation, and if most go one way (high or low) the calculation needs truing at that distance. A distance with 5 or more first-round shots under 50% hits is where to practice; the farthest with 80% or better is the range your record backs up. Cold-bore shots 20 points below your first-round rate, and a 10-point change over your last 3 range days, are pointed out too. With no clear pattern it says so rather than guess.",
  },
  dope: {
    title: 'DOPE',
    text: 'Data On Previous Engagements: the elevation (and wind) you actually needed at a distance, written down after you shot it. The app keeps DOPE per load, compares it with its own calculation, and uses it for truing. Your own confirmed DOPE beats any calculation.',
  },
  stationPressure: {
    title: 'Station pressure',
    text: 'The real air pressure where you are standing. Forecasts and phone weather apps show sea-level pressure (about 29.9 inHg / 1013 hPa) instead; at 5,000 ft the station pressure is nearer 24.9 inHg. Get weather here and a Kestrel both give station pressure. Using the sea-level number makes the app think the air is thicker than it is, so long shots land high.',
  },
  zeroWith: {
    title: 'Zeroed with another load',
    text: "Many shooters zero for one load and shoot a second without touching the scope, like 300 BLK subsonic on a supersonic zero. Pick the zero load here and the app works out this load's holds from that zero: the bore angle stays the same, and this load's own speed and BC do the rest. Bullets of different weight and speed also leave the barrel differently, so shoot this load at 100 yd on that zero and enter how far it hit from the aim point (high/low, left/right). Until you do, treat the holds as a starting point.",
  },
  zeroCross: {
    title: 'Zero crossings',
    text: 'The bullet leaves the barrel below your scope, rises up through the line of sight, peaks, then falls back down through it. So every zero has two crossing points. A 50 yd zero on a 5.56 AR typically crosses again near 200 yd, which is why the "50/200 zero" is popular: zeroing at either distance gives nearly the same path. The exact second distance depends on your load, velocity and sight height. The app shows both and lets you set the one you confirm on paper as the load\'s zero.',
  },
  mvUnconfirmed: {
    title: 'Velocity not confirmed',
    text: 'The muzzle velocity is the biggest input to drop. Box velocities come from the maker\'s test barrel (often 24 in), so a 16 in barrel is usually slower; the app estimates that, but every rifle differs. Until you chronograph the load or true it from real hits at distance, treat long-range holds as a starting point. The note goes away once you use a chronograph session as the velocity, true the load, or tap "It\'s measured" if you already entered a chronographed number.',
  },
  ammoTemp: {
    title: 'Ammo temperature',
    text: "Powder burns faster when it is warm, so muzzle velocity follows the temperature of the cartridges, not the air. Rounds left in the sun, on a hot mat or in a warm pocket can be 20–40 °F warmer than the air. Leave this blank to use the air temperature. It only matters for a load with a powder temperature sensitivity (fps per degree) set, and it clears itself after 12 hours so yesterday's number isn't used by mistake.",
  },
  densityAltitude: {
    title: 'Density altitude',
    text: 'Temperature, pressure and humidity rolled into one number: the altitude that has air this thin on a standard day. Thinner air (higher density altitude) means less drag and less drop. Hot days and high ground both raise it.',
  },
  truing: {
    title: 'Truing',
    text: 'Adjusting the calculation until it matches where your bullets actually land. Inside about 800 yd, drop mostly depends on muzzle velocity, so the app corrects MV. Farther out, BC matters more. Shoot at real distances, save the DOPE, then use True MV or Fit to all DOPE. See the Help page for the full steps.',
  },
  focalPlane: {
    title: 'First or second focal plane',
    text: 'In a first focal plane (FFP) scope the reticle grows with the magnification, so its MIL or MOA marks are right at every power. In a second focal plane (SFP) scope the reticle stays the same size and its marks are only right at one power, usually the highest. Set "Calibrated at" for an SFP scope, and hold at that power.',
  },
  dragModel: {
    title: 'G1 or G7',
    text: 'Two standard bullet shapes that a ballistic coefficient is measured against. G7 matches modern long, boat-tail match and hunting bullets closely, so one G7 number holds across the whole flight. G1 is a flat-base shape; G1 numbers are bigger and change with speed. Use G7 when the maker gives it. Never enter a G1 number as G7.',
  },
  bc: {
    title: 'Ballistic coefficient (BC)',
    text: "How well a bullet keeps its speed. Higher means less drop and less wind drift. It is from the box or the maker's site, and it is always tied to a drag model (G1 or G7). Sierra gives several G1 numbers for different speeds; the app uses them all.",
  },
  milMoa: {
    title: 'MIL and MOA',
    text: 'Two ways to measure angles in a scope. 1 MIL is 3.6 in at 100 yd (10 cm at 100 m); turrets usually click 0.1 MIL. 1 MOA is 1.047 in at 100 yd; turrets usually click 1/4 MOA. Use the same units for the turrets and the reticle if you can.',
  },
  sightHeight: {
    title: 'Sight height',
    text: 'From the middle of the bore to the middle of the scope. Measure from the top of the bolt or barrel to the top of the scope tube, add half the bore diameter and subtract half the tube diameter (half of 30 mm is 0.59 in). It matters most at short range.',
  },
  spinDrift: {
    title: 'Spin drift',
    text: 'A spinning bullet slowly drifts toward the direction of its twist: right with a right-hand twist. It is small up close and grows with range, around 0.1–0.2 MIL at 1000 yd. Leave it on.',
  },
  aeroJump: {
    title: 'Aerodynamic jump',
    text: 'A crosswind also moves the bullet up or down a little as it leaves the barrel. With a right-hand twist, wind from the left lifts the shot and wind from the right lowers it, about 0.1 MIL in a 10 mph full-value wind. Leave it on.',
  },
  coriolis: {
    title: 'Coriolis',
    text: 'The earth turns under the bullet while it flies. It moves impact a little left/right and up/down depending on latitude and shot direction. It only matters past about 1000 yd. It needs your latitude and the shot direction.',
  },
  windClock: {
    title: 'Wind by the clock',
    text: "Imagine a clock with you in the middle and the target at 12. Wind from 3 or 9 o'clock is full value; from 1–2, 4–5, 7–8 or 10–11 o'clock it is about half to most; from 12 or 6 it barely moves the bullet sideways. Give the speed and the hour it comes from; the app does the rest.",
  },
  sdEs: {
    title: 'SD and ES',
    text: 'Standard deviation (SD) and extreme spread (ES) of muzzle velocity from a chronograph. A low SD (under about 10 fps) keeps long-range shots from spreading up and down. Trust SD from 10 or more shots; ES grows as you shoot more.',
  },
  pointBlank: {
    title: 'Point-blank range',
    text: 'The farthest you can hold dead center and still hit inside the vital zone size you set, with no holdover. Zeroing a bit farther out stretches it.',
  },
  hitProbability: {
    title: 'Hit probability',
    text: "The chance the first shot lands on the target, given the target size, how sure you are of the range and wind, your rifle's precision and the muzzle velocity spread. The biggest cause of misses past a few hundred yards is almost always the wind call.",
  },
  tracking: {
    title: 'Turret tracking',
    text: 'Many scopes move a bit more or less than the turret says. Shoot a tall target: dial a large amount (say 10 MIL) at 100 yd and measure how far the group moved. The calculator on the rifle screen works out the percentage, and the app scales every click by it.',
  },
  sfpPower: {
    title: 'Power on a second focal plane scope',
    text: "On a second focal plane scope (most LPVOs and many hunting scopes) the reticle stays the same size while the target grows, so its marks are only true at one power, the calibrated one (often the top power). At lower power each mark covers more: at 4x on a scope calibrated at 6x, every mark covers 1.5 times as much. Pick the power you're on and the app converts every reticle hold, BDC mark and wind hold for it. Turret dialing isn't affected. Easiest is to shoot at the calibrated power whenever you hold.",
  },
  gunAction: {
    title: 'Bolt gun or AR',
    text: "Which kind of rifle it is. An AR's scope sits much higher above the bore (usually 2.5–2.8 in on a riser mount, against about 1.5–2.2 in on a bolt gun), which changes every hold inside about 200 yd; the checkup warns when an AR's sight height looks like a bolt gun's. The sight height helper measures at the bolt on a bolt gun and at the barrel on an AR, where the bolt is hidden in the upper. ARs are often zeroed at 50 yd, which crosses again near 200 yd: the range card shows both crossings.",
  },
  reticleStyle: {
    title: 'Reticle and reticle style',
    text: "The app draws your reticle by its style, at its MIL or MOA spacing, and marks where to put the target. Plain marks: hash marks on the crosshair. Christmas tree: rows of hold marks below the center with wind dots that widen as they go down (EBR-7C, MIL-XT, PR2, Tremor 3, DEV-L...): hold elevation on the rows and wind on the dots. BDC: holdover marks for a particular load (MSR BDC6, AR-BDC3, JM-1): enter the marks from your manual's subtension chart and the app says which mark to hold on. BDC marks match your load only roughly; trust the app's number over the mark's yardage label. On a second focal plane scope, all reticle holds are right only at the calibrated power. The drawing is simplified, not an exact copy of the maker's reticle.",
  },
  redDotHolds: {
    title: 'Holding with a red dot',
    text: 'You don\'t dial a red dot during a string, so the app gives every hold as inches (cm in metric) at the target: "hold 6 in high, 2 in right" means aim that far above and right of where you want to hit. On a 2 MOA dot, the dot covers about 2 in at 100 yd and 4 in at 200 yd, so the app also says holds in dot widths when that\'s handy. With a ring (EOTech 68 MOA, Holosun 65 MOA), putting the bottom of the ring on the target holds about half the ring high: 34 MOA, roughly 34 in at 100 yd. Zero first (50 or 100 yd is common), and enter your dot and ring size on the rifle page so the picture is to scale.',
  },
  digitalScope: {
    title: 'Digital and night vision scopes',
    text: "Digital day/night scopes such as the DNT ZULUS HD have no turrets: you zero them in the menu by freezing the picture and moving the reticle onto the bullet hole. So the app treats them like a red dot and gives holds as inches (cm) at the target, using the reticle you see on the screen. Some have their own built-in calculator; use one or the other, not both stacked. Their reticles stay the same size on screen as you zoom, so hash marks don't keep a fixed MOA or MIL value: hold by the inches the app gives you.",
  },
};

export const TRUING_GUIDE = `
<h3>How to true your rifle</h3>
<ol class="steps">
  <li><b>Get the inputs right first.</b> Measure the sight height. Chronograph your muzzle velocity (10 shots or more) and note the temperature. Check the turret tracking with a tall target if you have not.</li>
  <li><b>Use station pressure.</b> Tap Get weather here at the range, or use a Kestrel, so the conditions match the day you shoot.</li>
  <li><b>Confirm the zero</b> at 100 yd (or 100 m) with a 5-shot group. Every later number depends on it.</li>
  <li><b>Shoot a mid distance</b>, around 500–700 yd, where the bullet is still well above the speed of sound. Use the app's elevation, then correct until the group is centered. Shoot in calm wind if you can.</li>
  <li><b>Save it as DOPE</b> with what you actually dialed. The app records the conditions with it.</li>
  <li><b>True MV</b> on that entry. The app changes the muzzle velocity until it would have predicted your dial. A change of more than about 5% means an input above is wrong.</li>
  <li><b>Shoot far</b>, where the bullet slows toward the speed of sound (often 900–1200 yd). Save that DOPE too.</li>
  <li><b>Fit to all DOPE</b> with "MV and BC" once you have entries both mid and far. Entries far from the curve are probably mistakes: check them or delete them.</li>
  <li><b>Check it.</b> Shoot a distance you have not trued at. If the first shot is close, you are done. Back up your data.</li>
</ol>
<p class="hint">Re-true after a new lot of powder or bullets, a new barrel, or a big change in temperature if your powder is temperature-sensitive.</p>`;
