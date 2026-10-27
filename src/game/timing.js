/**
 * Owns delayed round/screen transitions. Animation/media clocks use seconds;
 * scheduled browser callbacks always use milliseconds (the *Ms names).
 * A new spin or exit invalidates the previous lifecycle, including callbacks
 * already queued by the browser. Named timers can coexist without overwriting.
 */
const RoundFlow = {
  timers: new Map,
  generation: 0,
  schedule(name, delayMs, callback) {
    this.cancel(name);
    const generation = this.generation;
    const timer = setTimeout(() => {
      if (generation !== this.generation || this.timers.get(name) !== timer) return;
      this.timers.delete(name);
      callback();
    }, delayMs);
    this.timers.set(name, timer);
    return timer;
  },
  cancel(name) {
    if (this.timers.has(name)) clearTimeout(this.timers.get(name));
    this.timers.delete(name);
  },
  cancelAll() {
    this.generation++;
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
  }
};

const TIMING = Object.freeze({
  micIntroSeconds: 1.35,
  lineWinSeconds: 1.8,
  bonusBannerMs: 2600,
  bonusSummaryMs: 2800,
  winTailMs: 1600,
  exitPollMs: 100,
  payoutDoneMs: 2000,
  crtOffMs: 800
});
