// Procedural sound: no audio files, just the Web Audio oscillator. A soft
// two-note blip when a scan completes, a rising chime for a discovery, a low
// thud for a hit, a bright tick for a pickup. M mutes; the first gesture wakes
// the audio context, because browsers demand one before any sound plays.
export function createSound() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (ctx === null) {
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        ctx = new AudioContext();
      } catch {
        ctx = null;
      }
    }
    if (ctx !== null && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, dur, type, gain) {
    if (muted) return;
    const ac = ensure();
    if (ac === null) return;
    try {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      g.gain.setValueAtTime(gain, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
      osc.connect(g);
      g.connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + dur);
    } catch {
      // Sound is decoration; a failure here never stops the game.
    }
  }

  function unlock() {
    ensure();
  }

  function toggleMute() {
    muted = !muted;
    return muted;
  }

  function isMuted() {
    return muted;
  }

  return {
    unlock,
    toggleMute,
    isMuted,
    scan: () => { tone(880, 0.18, 'sine', 0.12); setTimeout(() => tone(1320, 0.22, 'sine', 0.1), 90); },
    discovery: () => { tone(523, 0.2, 'triangle', 0.14); setTimeout(() => tone(784, 0.25, 'triangle', 0.12), 110); setTimeout(() => tone(1046, 0.3, 'triangle', 0.1), 220); },
    hit: () => tone(120, 0.25, 'sawtooth', 0.16),
    pickup: () => tone(1568, 0.1, 'sine', 0.08),
    click: () => tone(660, 0.06, 'square', 0.05),
  };
}
