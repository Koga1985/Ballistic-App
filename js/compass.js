// Phone compass heading (degrees true-ish: Android reports magnetic or true
// depending on the device). Point the top of the phone at the target.

export function readHeading(timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    let done = false;
    const finish = (fn, v) => {
      if (done) return;
      done = true;
      window.removeEventListener('deviceorientationabsolute', onAbs, true);
      window.removeEventListener('deviceorientation', onRel, true);
      clearTimeout(timer);
      fn(v);
    };
    const screenAngle = () => (screen.orientation?.angle ?? window.orientation ?? 0);
    const onAbs = (e) => {
      if (typeof e.alpha === 'number') finish(resolve, norm(360 - e.alpha + screenAngle()));
    };
    const onRel = (e) => {
      // iOS Safari gives webkitCompassHeading on the plain event.
      if (typeof e.webkitCompassHeading === 'number') finish(resolve, norm(e.webkitCompassHeading + screenAngle()));
      else if (e.absolute && typeof e.alpha === 'number') finish(resolve, norm(360 - e.alpha + screenAngle()));
    };
    const timer = setTimeout(() => finish(reject, new Error('No compass reading. Enter the direction by hand.')), timeoutMs);

    const start = () => {
      window.addEventListener('deviceorientationabsolute', onAbs, true);
      window.addEventListener('deviceorientation', onRel, true);
    };
    const DOE = window.DeviceOrientationEvent;
    if (DOE && typeof DOE.requestPermission === 'function') {
      DOE.requestPermission()
        .then((r) => (r === 'granted' ? start() : finish(reject, new Error('Compass permission was denied.'))))
        .catch(() => finish(reject, new Error('Compass permission was denied.')));
    } else if (DOE) {
      start();
    } else {
      finish(reject, new Error('This browser has no compass access.'));
    }
  });
}

function norm(d) {
  return ((Math.round(d) % 360) + 360) % 360;
}
