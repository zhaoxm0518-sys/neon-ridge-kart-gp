// audio.js — fully synthesized sound: engine hum, countdown beeps,
// pickup chime, boost whoosh, ink splash, bump and finish fanfare.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
    return true;
  }
  function tone(freq, dur, type = 'square', vol = 0.12, slideTo = null, delay = 0) {
    if (muted || !ensure()) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }
  function noise(dur, vol = 0.14, freq = 1200) {
    if (muted || !ensure()) return;
    const size = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, size, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < size; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / size);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start();
  }
  return {
    unlock() { ensure(); },
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      return muted;
    },
    engine(speedPct, racing) {
      if (!ctx || !engineOsc) return;
      const target = muted || !racing ? 0 : 0.018 + speedPct * 0.03;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(55 + speedPct * 165, ctx.currentTime, 0.06);
    },
    beep(go) { tone(go ? 880 : 440, go ? 0.45 : 0.18, 'square', 0.14); },
    pickup() { tone(660, 0.1, 'square', 0.1); tone(990, 0.14, 'square', 0.1, null, 0.08); tone(1320, 0.2, 'square', 0.09, null, 0.16); },
    boost() { noise(0.55, 0.16, 700); tone(220, 0.5, 'sawtooth', 0.07, 880); },
    splash() { noise(0.4, 0.18, 500); tone(300, 0.35, 'sine', 0.12, 70); },
    bump() { tone(90, 0.16, 'sine', 0.2, 45); noise(0.12, 0.1, 300); },
    bell() { tone(1568, 0.5, 'sine', 0.12); tone(1568, 0.5, 'sine', 0.12, null, 0.28); },
    fanfare() {
      [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.32, 'square', 0.11, null, i * 0.16));
    },
  };
}
