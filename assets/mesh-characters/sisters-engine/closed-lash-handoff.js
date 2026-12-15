// A half-lidded eye closes on its original lash, then that single closed line
// lifts into the smile. Negative coordinates travel along the closed lash art;
// positive coordinates are the existing natural eye's actual aperture.
export function withClosedLashHandoff(native) {
  const sides = ['left', 'right'];
  const route = {};
  let shown, savedSleepAge, resumeAge;
  function sleepAge(elapsed) {
    return resumeAge === null ? elapsed : resumeAge + Math.max(0, elapsed - .42);
  }
  function reset() {
    native.reset();
    savedSleepAge = resumeAge = null;
    shown = { left: { open: 1, family: 0 }, right: { open: 1, family: 0 } };
    route.left = route.right = null;
  }
  reset();
  function retarget(now, single) {
    native.retarget(now, single);
    for (const side of single ? [single] : sides) {
      if (!route[side]) continue;
      const pose = shown[side];
      if (pose.family > 0 && pose.family < 1) {
        route[side] = { from: -pose.family, target: -Math.round(pose.family), start: now, duration: .09 };
      } else {
        route[side] = null;
        native.seed(side, pose);
        native.retarget(now, side);
      }
    }
  }
  function expression(now, from, to, elapsed) {
    if (from === 'sleepy' && to === 'happy') savedSleepAge = sleepAge(elapsed);
    // On a quick reversal recover the half-lidded pose the viewer just saw.
    // Its slow idle oscillation continues after the entrance finishes.
    resumeAge = from === 'happy' && to === 'sleepy' && elapsed <= .65 ? savedSleepAge : null;
    if (to !== 'happy') savedSleepAge = null;
    if (!((from === 'sleepy' && to === 'happy') || (from === 'happy' && to === 'sleepy'))) {
      retarget(now);
      return;
    }
    for (const side of sides) {
      const pose = shown[side];
      if (pose.open > .001 && pose.family > .999) {
        // A wink in progress owns this eye until it can rejoin its native route.
        retarget(now, side);
        continue;
      }
      const coord = pose.open > 0 ? pose.open : -pose.family;
      route[side] = { from: coord, target: to, start: now,
        duration: Math.max(.12, .305 * Math.abs((to === 'happy' ? -1 : .6) - coord)) };
    }
  }
  return {
    reset, retarget, expression, sleepAge,
    active(side) { return Boolean(side ? route[side] : route.left || route.right) || native.active(side); },
    sample(goals, now, options) {
      if (options.immediate) route.left = route.right = null;
      const result = native.sample(goals, now, options);
      for (const side of sides) {
        const trip = route[side];
        if (!trip) continue;
        const t = Math.max(0, Math.min(1, (now - trip.start) / trip.duration));
        const weight = t * t * (3 - 2 * t);
        const end = trip.target === 'sleepy' ? goals[side].open : trip.target === 'happy' ? -1 : trip.target;
        const coord = trip.from + (end - trip.from) * weight;
        const pose = { open: Math.max(0, coord), family: Math.max(0, -coord) };
        result[side] = pose;
        if (t === 1) {
          pose.open = Math.max(0, end);
          pose.family = Math.max(0, -end);
          native.seed(side, pose);
          if (typeof trip.target === 'number') native.retarget(now, side);
          route[side] = null;
        }
      }
      shown = result;
      return result;
    },
  };
}
