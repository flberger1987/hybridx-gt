// What each event does to the car. One table, so every stop in the app means the same thing.
//   lost      the link dropped: a thumb that is still down must lift before the gas works again
//   restored  the link is back: same rule for a thumb that is down now
//   user, blur, menu   stop: zero the controls and let the car roll out gently, so the wheels do not lock (drive.js)
//   link      the link is gone: gas off at once, nothing can be sent any more
// asleep(): the page is about to stop running, so there is no time to roll out.
// resetControls() puts the controls on screen back to zero.
export function createSafety({ drive, resetControls, asleep = () => false }) {
  const stop = (why) => () => { drive.halt(why, { now: why === 'link' || asleep() }); resetControls(); };
  const table = {
    lost: () => { drive.linkLost(); resetControls(); },
    restored: () => drive.linkBack(),
    user: stop('user'), link: stop('link'), blur: stop('blur'), menu: stop('menu'),
  };
  return { on(event) { table[event]?.(); } };
}
