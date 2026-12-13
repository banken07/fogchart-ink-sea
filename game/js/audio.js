// Tiny WebAudio synth: no audio files, everything is oscillators offline.
let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function tone(freq, dur, type = 'sine', gain = 0.05, when = 0) {
  if (muted) return;
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(amp).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur);
  } catch { /* audio is decoration; never break the game for it */ }
}

export const sfx = {
  step() { tone(220, 0.05, 'triangle', 0.015); },
  bump() { tone(110, 0.08, 'square', 0.02); },
  key() { tone(880, 0.12, 'sine', 0.05); tone(1318, 0.16, 'sine', 0.04, 0.07); },
  gate() { tone(196, 0.3, 'sawtooth', 0.03); tone(392, 0.35, 'triangle', 0.05, 0.1); },
  relic() { tone(1046, 0.1, 'sine', 0.045); tone(1568, 0.14, 'sine', 0.035, 0.06); },
  flask() { tone(523, 0.12, 'sine', 0.04); tone(784, 0.16, 'sine', 0.04, 0.08); },
  portal() { tone(392, 0.25, 'sine', 0.05); tone(1174, 0.3, 'sine', 0.04, 0.08); },
  trap() { tone(147, 0.2, 'sawtooth', 0.04); },
  hurt() { tone(164, 0.25, 'square', 0.05); tone(110, 0.3, 'square', 0.04, 0.08); },
  danger() { tone(466, 0.14, 'square', 0.03); tone(466, 0.14, 'square', 0.03, 0.18); },
  feat() { [659, 880, 1108].forEach((f, i) => tone(f, 0.16, 'triangle', 0.05, i * 0.09)); },
  upgrade() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'triangle', 0.05, i * 0.08)); },
  clear() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.3, 'triangle', 0.055, i * 0.11)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.32, 'triangle', 0.05, i * 0.14)); },
};
