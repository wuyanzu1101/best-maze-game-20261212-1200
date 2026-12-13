// Emberlight's sound, all synthesised in the browser: no audio files, no
// network, nothing to load. A soft stone-room hush underfoot, glassy chimes
// for gems, a brass clunk for the key and the gate, and a low warning pulse
// when the oil runs thin. Everything is created on the first user gesture,
// as browsers require, and M mutes the whole deep.

let ctx = null;
let master = null;
let muted = false;
let ambientNodes = null;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  startAmbient();
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

export function isMuted() { return muted; }

function tone({ freq, freqEnd, type = 'sine', dur = 0.2, gain = 0.2, delay = 0 }) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
  env.gain.setValueAtTime(0, t0);
  env.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(env).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst({ dur = 0.12, gain = 0.12, freq = 900, delay = 0 }) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  filter.Q.value = 0.9;
  const env = ctx.createGain();
  env.gain.value = gain;
  src.connect(filter).connect(env).connect(master);
  src.start(t0);
}

// The room tone: two detuned low sines through a slow swell, barely there,
// so silence itself feels like stone.
function startAmbient() {
  if (!ctx || ambientNodes) return;
  const gain = ctx.createGain();
  gain.gain.value = 0.016;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 0.007;
  lfo.connect(lfoGain).connect(gain.gain);
  const oscA = ctx.createOscillator();
  oscA.type = 'sine';
  oscA.frequency.value = 73.4;
  const oscB = ctx.createOscillator();
  oscB.type = 'sine';
  oscB.frequency.value = 110.2;
  oscA.connect(gain);
  oscB.connect(gain);
  gain.connect(master);
  oscA.start(); oscB.start(); lfo.start();
  ambientNodes = { gain, oscA, oscB, lfo };
}

export const sfx = {
  step() { noiseBurst({ dur: 0.07, gain: 0.05, freq: 420 + Math.random() * 160 }); },
  bump() { tone({ freq: 96, freqEnd: 60, type: 'triangle', dur: 0.1, gain: 0.1 }); },
  gem() {
    tone({ freq: 1320, dur: 0.16, gain: 0.12 });
    tone({ freq: 1980, dur: 0.22, gain: 0.09, delay: 0.05 });
  },
  key() {
    tone({ freq: 880, type: 'triangle', dur: 0.14, gain: 0.16 });
    tone({ freq: 1174, type: 'triangle', dur: 0.2, gain: 0.16, delay: 0.09 });
    noiseBurst({ dur: 0.05, gain: 0.08, freq: 3200, delay: 0.02 });
  },
  flask() {
    tone({ freq: 520, freqEnd: 780, type: 'sine', dur: 0.18, gain: 0.12 });
    noiseBurst({ dur: 0.14, gain: 0.05, freq: 1400 });
  },
  locked() {
    tone({ freq: 220, type: 'square', dur: 0.09, gain: 0.06 });
    tone({ freq: 196, type: 'square', dur: 0.12, gain: 0.06, delay: 0.1 });
  },
  unlock() {
    noiseBurst({ dur: 0.2, gain: 0.1, freq: 700 });
    tone({ freq: 392, type: 'triangle', dur: 0.3, gain: 0.16, delay: 0.08 });
    tone({ freq: 587, type: 'triangle', dur: 0.4, gain: 0.16, delay: 0.2 });
  },
  wispHit() {
    tone({ freq: 740, freqEnd: 180, type: 'sawtooth', dur: 0.32, gain: 0.1 });
    noiseBurst({ dur: 0.25, gain: 0.1, freq: 500 });
  },
  lowOil() { tone({ freq: 440, dur: 0.14, gain: 0.07 }); },
  lanternOut() {
    tone({ freq: 660, freqEnd: 110, type: 'sine', dur: 0.7, gain: 0.14 });
    noiseBurst({ dur: 0.4, gain: 0.08, freq: 900 });
  },
  win() {
    [523, 659, 784, 1046].forEach((freq, i) =>
      tone({ freq, type: 'triangle', dur: 0.42, gain: 0.15, delay: i * 0.11 }));
    tone({ freq: 1318, dur: 0.7, gain: 0.1, delay: 0.46 });
  },
  click() { tone({ freq: 700, dur: 0.06, gain: 0.07 }); },
};
