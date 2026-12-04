// Kestrel Deep — sound: everything is synthesized with the Web Audio API,
// a few oscillators and no audio files, so the game stays silent until the
// player first interacts and never needs a network request.

// The audio context is created lazily on the first user gesture; every sound
// is a no-op before that, so screenshot mode (no gesture) stays silent.
let audioContext = null;
let audioMuted = false;

function ensureAudio() {
  if (audioContext) return audioContext;
  try {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    audioContext = new Ctor();
    if (audioContext.state === 'suspended') audioContext.resume();
  } catch (err) {
    audioContext = null;
  }
  return audioContext;
}

// One short tone: frequency, duration, waveform and volume.
function playTone(freq, duration, type, volume, when) {
  const ctx = ensureAudio();
  if (!ctx || audioMuted) return;
  try {
    const t0 = ctx.currentTime + (when || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(volume || 0.12, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
  } catch (err) {
    // Sound is garnish: a failure here must never break the game.
  }
}

// A soft filtered noise burst for the thruster: a sawtooth swept down, quiet.
function playThrustBlip() {
  const ctx = ensureAudio();
  if (!ctx || audioMuted) return;
  try {
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(90, t0);
    osc.frequency.exponentialRampToValueAtTime(55, t0 + 0.18);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.045, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.2);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.25);
  } catch (err) {
    // Sound is garnish.
  }
}

// The scan answers: a rising ping that lands when the pulse returns.
function playScanSound() {
  playTone(660, 0.16, 'sine', 0.12, 0);
  playTone(990, 0.22, 'sine', 0.1, 0.14);
  playTone(1320, 0.3, 'sine', 0.09, 0.3);
}

// Drilling: three low thuds, one per second of the dig.
function playMineSound() {
  playTone(140, 0.14, 'triangle', 0.14, 0);
  playTone(120, 0.14, 'triangle', 0.14, 0.35);
  playTone(180, 0.2, 'triangle', 0.14, 0.7);
}

// A find lands: a bright two-note chime.
function playDiscoverySound() {
  playTone(880, 0.18, 'sine', 0.12, 0);
  playTone(1174, 0.34, 'sine', 0.11, 0.12);
}

// Docking clunks home: low, then settled.
function playDockSound() {
  playTone(220, 0.2, 'triangle', 0.13, 0);
  playTone(330, 0.3, 'sine', 0.1, 0.16);
}

// Hull alarm: two short warnings.
function playAlarmSound() {
  playTone(440, 0.14, 'square', 0.06, 0);
  playTone(415, 0.14, 'square', 0.06, 0.18);
}

// Victory: a small rising arpeggio.
function playVictorySound() {
  const notes = [523, 659, 784, 1046];
  for (let i = 0; i < notes.length; i++) {
    playTone(notes[i], 0.34, 'sine', 0.11, i * 0.16);
  }
}

// Defeat: a slow fall.
function playDefeatSound() {
  playTone(392, 0.4, 'triangle', 0.1, 0);
  playTone(311, 0.5, 'triangle', 0.1, 0.3);
  playTone(233, 0.8, 'triangle', 0.09, 0.65);
}
