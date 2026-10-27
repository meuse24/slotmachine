// Both sample curves and this frequency are embedded by the assembler.
const LOGO_PULSE_HZ = __LOGO_PULSE_HZ__;

// BEGIN BAKED LOGO PULSE
const MENU_PULSES = Object.freeze(__LOGO_PULSES__);

// END BAKED LOGO PULSE
// Track-specific bass envelopes and speaker rings follow the media clock, including file://.
const LogoPulse = {
  targets: [ 'intro', 'outro' ].map(id => {
    const wrapper = document.createElement('div');
    wrapper.className = 'screen-brand';
    wrapper.innerHTML = `<svg class="brand-logo" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 140" role="img" aria-label="m24 ghettoblaster" focusable="false">\n      <path d="M219 30 259 3" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>\n      <path d="M91 28V10h98v18" fill="none" stroke="#000" stroke-width="12" stroke-linejoin="round"/>\n      <path d="M91 24V10h98v14" fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>\n      <rect x="18" y="132" width="32" height="7" rx="3" fill="#000"/><rect x="230" y="132" width="32" height="7" rx="3" fill="#000"/>\n      <rect x="2" y="29" width="276" height="104" rx="10" fill="#fff" stroke="#000" stroke-width="2.5"/>\n      <path d="M12 39h256" stroke="#fff" stroke-opacity=".6"/>\n      <g fill="#000" stroke="#fff" stroke-width="1.5">\n        <rect x="11" y="46" width="88" height="78" rx="6"/><rect x="181" y="46" width="88" height="78" rx="6"/>\n        <rect x="106" y="47" width="68" height="32" rx="4"/>\n        <rect x="106" y="85" width="68" height="36" rx="4"/>\n      </g>\n      <g transform="translate(112 49) scale(.39)">\n      <rect x="1" y="1" width="142" height="70" rx="20" fill="#000"/>\n      <path d="M17 49V29h8v3c3-5 10-5 14 0 5-6 16-4 16 5v12h-8V38c0-5-7-5-7 0v11h-8V38c0-5-7-5-7 0v11z" fill="#fff"/>\n      <path d="M64 29c0-12 27-13 27 1 0 7-9 10-17 15h18v7H63v-7c12-8 20-11 20-15 0-5-11-5-11 0z" fill="#e67842"/>\n      <path d="M114 21h10v19h6v7h-6v6h-8v-6H98v-7zm2 9-10 10h10z" fill="#e67842"/>\n      <path d="M19 59h106" stroke="#fff" stroke-width="3" stroke-linecap="round"/>\n      </g>\n      <rect x="113" y="91" width="54" height="21" rx="3" fill="#000" stroke="#fff"/>\n      <path d="M120 94h40l-5 15h-30z" fill="#000"/>\n      <g fill="#fff" stroke="#000"><circle cx="124" cy="101" r="4"/><circle cx="156" cy="101" r="4"/></g>\n      <path d="M128 101h24" stroke="#fff"/>\n      <g fill="#fff"><rect x="113" y="116" width="8" height="3"/><rect x="124" y="116" width="8" height="3"/><rect x="135" y="116" width="8" height="3"/><rect x="146" y="116" width="8" height="3"/><rect x="157" y="116" width="9" height="3"/></g>\n      <g fill="#fff" stroke="#000"><circle cx="18" cy="36" r="2"/><circle cx="262" cy="36" r="2"/><circle cx="18" cy="127" r="2"/><circle cx="262" cy="127" r="2"/></g>\n      ${[ 55, 225 ].map(cx => `<circle cx="${cx}" cy="85" r="35" fill="#000" stroke="#fff" stroke-width="2"/>\n        <g class="speaker-membrane">\n          <circle cx="${cx}" cy="85" r="28" fill="#fff" stroke="#000" stroke-width="3"/>\n          <circle cx="${cx}" cy="85" r="21" fill="none" stroke="#000" stroke-opacity="1"/>\n          <circle cx="${cx}" cy="85" r="11" fill="#000" stroke="#fff" stroke-width="1.5"/>\n          <path d="M${cx - 6} 82q6-8 12 0" fill="none" stroke="#fff" stroke-opacity="1"/>\n        </g>`).join('')}\n    </svg>`;
    const screen = $(id), logo = wrapper.firstElementChild;
    screen.querySelector('.screen-inner').prepend(wrapper);
    const silhouette = document.createElement('img');
    silhouette.className = 'brand-silhouette';
    silhouette.src = 'assets/logoFace.png';
    silhouette.alt = 'Silhouette';
    silhouette.width = 1530;
    silhouette.height = 1530;
    silhouette.draggable = false;
    wrapper.append(silhouette);
    {
      const button = document.createElement('button');
      button.id = id === 'intro' ? 'ghetto-sound' : 'ghetto-sound-outro';
      button.className = 'ghetto-sound';
      button.type = 'button';
      button.setAttribute('aria-pressed', 'false');
      button.setAttribute('aria-label', 'Turn on rap music');
      button.innerHTML = '<svg viewBox="0 0 32 24" aria-hidden="true"><path d="M3 9h5l7-6v18l-7-6H3zM20 7q5 5 0 10m5-14q9 9 0 18"/></svg><span>RAP VIBES</span><span class="sound-action">SOUND OFF</span><small class="sound-status">HIT IT!</small>';
      wrapper.prepend(button);
    }
    const membranes = [ ...logo.querySelectorAll('.speaker-membrane') ];
    const rings = [ 0, 1, 2, 3, 4, 5 ].map(i => {
      const ring = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      for (const [k, v] of Object.entries({
        class: 'music-ring',
        cx: i < 3 ? 55 : 225,
        cy: 85,
        r: 35,
        'aria-hidden': 'true'
      })) ring.setAttribute(k, v);
      logo.insertBefore(ring, membranes[i < 3 ? 0 : 1]);
      return ring;
    });
    return {
      screen: screen,
      logo: logo,
      membranes: membranes,
      rings: rings,
      next: 0
    };
  }),
  motion: matchMedia('(prefers-reduced-motion: reduce)'),
  target: null,
  track: null,
  lastIndex: -1,
  lastRing: -Infinity,
  scale: 1,
  reset() {
    if (this.target) {
      for (const membrane of this.target.membranes) membrane.style.removeProperty('transform');
      for (const ring of this.target.rings) ring.animation?.cancel();
    }
    this.target = null;
    this.track = null;
    this.lastIndex = -1;
    this.lastRing = -Infinity;
    this.scale = 1;
  },
  ring(strength) {
    const t = this.target, pair = [ t.rings[t.next], t.rings[t.next + 3] ];
    t.next = (t.next + 1) % 3;
    for (const ring of pair) {
      ring.animation?.cancel();
      ring.classList.toggle('music-hit', strength >= .9);
      ring.animation = ring.animate([ {
        transform: 'scale(1)',
        opacity: .35 + .5 * strength
      }, {
        transform: `scale(${1.5 + .9 * strength})`,
        opacity: 0
      } ], {
        duration: 520 + 360 * strength,
        easing: 'cubic-bezier(.16,1,.3,1)'
      });
    }
  },
  tick() {
    const track = Music.want, pulse = MENU_PULSES[track], a = Music.els[track], target = this.targets.find(t => !t.screen.classList.contains('hidden'));
    if (!target || !pulse || document.hidden || this.motion.matches || !Music.enabled || !a || a.failed || a.paused || a.muted || a.seeking || a.readyState < 3 || a.volume <= .002) {
      this.reset();
      return;
    }
    // Sample the actual media clock so pauses, seeks and loops stay in sync.
    const index = Math.floor(a.currentTime * LOGO_PULSE_HZ), sample = pulse[index];
    if (sample === undefined) {
      this.reset();
      return;
    }
    if (target !== this.target || track !== this.track) {
      this.reset();
      this.target = target;
      this.track = track;
    }
    const last = this.lastIndex;
    this.lastIndex = index;
    if (index < this.lastRing) this.lastRing = -Infinity;
    // Scan small frame gaps for missed onsets; do not replay hits after a seek.
    if (last >= 0 && index > last && index - last <= 8) {
      let hit = 0;
      // The instrumental has a much quieter intro: let its smaller bass attacks
      // emit softer rings while preserving the vocal track's original threshold.
      const minLevel = track === 'loop' ? 5 : 9, minRise = track === 'loop' ? 2 : 4;
      for (let k = last + 1; k <= index; k++) {
        const level = parseInt(pulse[k], 16), rise = level - parseInt(pulse[k - 1], 16);
        if (rise >= minRise && level >= minLevel && k - this.lastRing >= 6) {
          this.lastRing = k;
          hit = Math.max(hit, level / 15);
        }
      }
      if (hit) this.ring(hit);
    }
    // Keep the cone within its fixed mounting ring, like a speaker suspension.
    const strength = parseInt(sample, 16) / 15, scale = Math.round((1 + strength * (.5 + .5 * strength) * .18) * 1000) / 1000;
    if (scale !== this.scale) {
      this.scale = scale;
      for (const membrane of target.membranes) membrane.style.transform = `scale(${scale})`;
    }
  }
};

LogoPulse.motion.addEventListener('change', () => LogoPulse.tick());

// Suspend audio in hidden tabs; restore only tracks that were playing before.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) ReloadFX.stop();
  if (document.hidden) LogoPulse.reset();
  if (SFX.ctx) document.hidden ? SFX.ctx.suspend() : SFX.ctx.resume();
  for (const n in Music.els) {
    const a = Music.els[n];
    if (document.hidden) {
      a.wasPlaying = !a.paused;
      a.pause();
    } else if (a.wasPlaying && a.target > 0) {
      const pr = a.play();
      if (pr && pr.catch) pr.catch(() => {});
    }
  }
});
