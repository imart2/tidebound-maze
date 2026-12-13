// Synthesised WebAudio sounds: no audio files, everything made on the spot.
let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, when = 0, slideTo = null) {
  if (muted) return;
  const ac = ensureCtx();
  if (!ac) return;
  const t = ac.currentTime + when;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export const sfx = {
  step() { tone(180 + Math.random() * 40, 0.06, 'triangle', 0.035); },
  bump() { tone(90, 0.09, 'square', 0.05); },
  pearl() { tone(880, 0.16, 'sine', 0.14); tone(1318, 0.24, 'sine', 0.12, 0.09); },
  bag() { tone(140, 0.14, 'triangle', 0.16, 0, 70); },
  splash() { tone(420, 0.3, 'sine', 0.1, 0, 140); },
  locked() { tone(220, 0.14, 'square', 0.07); tone(185, 0.18, 'square', 0.07, 0.12); },
  win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.34, 'triangle', 0.14, i * 0.13)); },
  drown() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.36, 'sine', 0.13, i * 0.16)); },
  unlock() { tone(659, 0.18, 'triangle', 0.13); tone(988, 0.3, 'triangle', 0.13, 0.12); },
};
