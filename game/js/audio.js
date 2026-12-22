"use strict";
/* audio.js — tiny WebAudio synth: engine hum, pickups, boosts, spins and
   the finish fanfare. No audio files, everything is oscillators + noise. */

const SoundBank = (() => {
  let ctx = null, engineOsc = null, engineGain = null, muted = false;

  function ensureContext() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return ctx; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    engineOsc = ctx.createOscillator();
    engineOsc.type = "sawtooth";
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass"; filter.frequency.value = 900;
    engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo, delay) {
    if (muted || !ensureContext()) return;
    const t0 = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    gain.gain.setValueAtTime(vol || 0.16, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  function noiseBurst(dur, vol, filterFreq) {
    if (muted || !ensureContext()) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass"; filter.frequency.value = filterFreq || 1200;
    const gain = ctx.createGain(); gain.gain.value = vol || 0.2;
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start();
  }

  return {
    unlock() { ensureContext(); },
    toggleMute() { muted = !muted; if (engineGain) engineGain.gain.value = 0; return muted; },
    setEngine(speedRatio, drifting) {
      if (!ctx || muted) return;
      const wobble = Math.sin(performance.now() * 0.03) * 3;
      const target = 55 + speedRatio * 165 + (drifting ? 22 : 0) + wobble;
      engineOsc.frequency.setTargetAtTime(target, ctx.currentTime, 0.06);
      engineGain.gain.setTargetAtTime(speedRatio > 0.02 ? 0.045 : 0.012, ctx.currentTime, 0.09);
    },
    silenceEngine() { if (engineGain) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05); },
    countBeep(final) { tone(final ? 880 : 440, final ? 0.42 : 0.16, "square", 0.14); },
    pickup() { tone(740, 0.12, "triangle", 0.18, 1180); tone(1180, 0.16, "triangle", 0.14, 1560, 0.07); },
    coin() { tone(1320, 0.09, "square", 0.07, 1760); },
    boost() { noiseBurst(0.45, 0.22, 700); tone(220, 0.45, "sawtooth", 0.1, 660); },
    driftTier(tier) { tone(520 + tier * 220, 0.14, "triangle", 0.16, 780 + tier * 260); },
    rocketLaunch() { noiseBurst(0.5, 0.2, 1600); tone(300, 0.5, "sawtooth", 0.08, 980); },
    shieldUp() { tone(520, 0.3, "sine", 0.16, 1040); },
    inkDrop() { tone(300, 0.2, "sine", 0.14, 120); },
    magnet() { tone(440, 0.35, "triangle", 0.15, 880); },
    spinOut() { tone(700, 0.55, "square", 0.12, 140); noiseBurst(0.3, 0.14, 500); },
    bump() { noiseBurst(0.12, 0.18, 300); tone(110, 0.12, "sine", 0.16, 70); },
    lapChime() { tone(659, 0.16, "triangle", 0.16); tone(988, 0.24, "triangle", 0.16, null, 0.13); },
    fanfare() {
      [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.34, "triangle", 0.18, null, i * 0.16));
    }
  };
})();
