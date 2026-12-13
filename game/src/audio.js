// Synthesized WebAudio SFX — no assets. Starts on first user gesture.
let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensure() {
  if (muted) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, { type = 'sine', gain = 0.12, slide = 0, delay = 0 } = {}) {
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, { gain = 0.1, delay = 0, low = 400 } = {}) {
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const len = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = low;
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.07, { type: 'triangle', gain: 0.06 }); },
  cursor() { tone(440, 0.04, { type: 'triangle', gain: 0.03 }); },
  step() { noise(0.06, { gain: 0.04, low: 700 }); },
  confirm() { tone(523, 0.09, { type: 'triangle', gain: 0.08 }); tone(784, 0.12, { type: 'triangle', gain: 0.08, delay: 0.07 }); },
  cancel() { tone(392, 0.1, { type: 'triangle', gain: 0.06, slide: -120 }); },
  swing() { noise(0.14, { gain: 0.09, low: 2400 }); },
  shoot() { tone(980, 0.16, { type: 'sawtooth', gain: 0.04, slide: -620 }); },
  hit() { noise(0.16, { gain: 0.16, low: 900 }); tone(140, 0.18, { type: 'square', gain: 0.07, slide: -60 }); },
  crit() { noise(0.22, { gain: 0.2, low: 1400 }); tone(880, 0.2, { type: 'square', gain: 0.06, slide: 440 }); },
  miss() { noise(0.12, { gain: 0.05, low: 3000 }); },
  heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.22, { type: 'sine', gain: 0.07, delay: i * 0.09 })); },
  death() { tone(220, 0.45, { type: 'triangle', gain: 0.11, slide: -150 }); noise(0.3, { gain: 0.06, low: 500 }); },
  levelup() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.2, { type: 'triangle', gain: 0.08, delay: i * 0.08 })); },
  turn() { tone(392, 0.16, { type: 'triangle', gain: 0.08 }); tone(587, 0.22, { type: 'triangle', gain: 0.08, delay: 0.12 }); },
  enemyTurn() { tone(311, 0.2, { type: 'triangle', gain: 0.08 }); tone(233, 0.3, { type: 'triangle', gain: 0.08, delay: 0.14 }); },
  victory() { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, 0.34, { type: 'triangle', gain: 0.09, delay: i * 0.16 })); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.42, { type: 'triangle', gain: 0.09, delay: i * 0.22 })); },
};
