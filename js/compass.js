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
    const screenAngle = () => screen.orientation?.angle ?? window.orientation ?? 0;
    const onAbs = (e) => {
      if (typeof e.alpha === 'number') finish(resolve, norm(360 - e.alpha + screenAngle()));
    };
    const onRel = (e) => {
      // iOS Safari gives webkitCompassHeading on the plain event.
      if (typeof e.webkitCompassHeading === 'number') finish(resolve, norm(e.webkitCompassHeading + screenAngle()));
      else if (e.absolute && typeof e.alpha === 'number') finish(resolve, norm(360 - e.alpha + screenAngle()));
    };
    const timer = setTimeout(
      () => finish(reject, new Error('No compass reading. Allow motion sensors for this site in Chrome, or enter the direction by hand.')),
      timeoutMs,
    );

    const start = () => {
      window.addEventListener('deviceorientationabsolute', onAbs, true);
      window.addEventListener('deviceorientation', onRel, true);
    };
    const DOE = window.DeviceOrientationEvent;
    if (DOE && typeof DOE.requestPermission === 'function') {
      // iPhone asks first. Elsewhere this may be refused while the sensor
      // still works, so listen anyway and let the timeout report failure.
      DOE.requestPermission().then(start, start);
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

/**
 * Up/down angle from the phone's tilt, averaged over a moment so a shaky
 * hand does not matter. Lay the phone screen-up along the barrel (top edge
 * toward the target), or sight along its top edge. + = uphill.
 */
export function readTilt(durationMs = 1500) {
  return new Promise((resolve, reject) => {
    const samples = [];
    const onEvt = (e) => {
      if (typeof e.beta !== 'number') return;
      // Portrait: front-back tilt is beta. Landscape: it is gamma.
      const a = screen.orientation?.angle ?? window.orientation ?? 0;
      const v = a === 90 ? -e.gamma : a === 270 || a === -90 ? e.gamma : e.beta;
      if (typeof v === 'number') samples.push(v);
    };
    const stop = () => window.removeEventListener('deviceorientation', onEvt, true);
    const start = () => {
      window.addEventListener('deviceorientation', onEvt, true);
      setTimeout(() => {
        stop();
        if (samples.length < 3) {
          reject(new Error('No tilt reading. Allow motion sensors for this site in Chrome, or enter the angle by hand.'));
          return;
        }
        const avg = samples.reduce((x, y) => x + y, 0) / samples.length;
        if (Math.abs(avg) > 60) {
          reject(new Error('Hold the phone screen-up along the barrel, not upright.'));
          return;
        }
        resolve(Math.round(avg));
      }, durationMs);
    };
    const DOE = window.DeviceOrientationEvent;
    if (DOE && typeof DOE.requestPermission === 'function') {
      DOE.requestPermission().then(start, start);
    } else if (DOE) {
      start();
    } else {
      reject(new Error('This browser has no tilt sensor access.'));
    }
  });
}
