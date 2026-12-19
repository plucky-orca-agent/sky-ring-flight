// audio.js — synthesized engine, wind and cockpit sounds. No audio files.
export function createAudioEngine() {
  let ctx = null, engineOsc = null, engineGain = null, windGain = null, muted = false;
  function ensureStarted() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth';
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass'; engineFilter.frequency.value = 420;
      engineGain = ctx.createGain(); engineGain.gain.value = 0;
      engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
      engineOsc.start();
      const noise = ctx.createBufferSource();
      const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      noise.buffer = buffer; noise.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass'; windFilter.frequency.value = 900;
      windGain = ctx.createGain(); windGain.gain.value = 0;
      noise.connect(windFilter).connect(windGain).connect(ctx.destination);
      noise.start();
    } catch { ctx = null; }
  }
  function tone(freq, dur, type = 'sine', vol = 0.16, slideTo = null, delay = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }
  return {
    ensureStarted,
    toggleMute() { muted = !muted; if (muted && engineGain) { engineGain.gain.value = 0; windGain.gain.value = 0; } return muted; },
    get muted() { return muted; },
    updateEngine(throttle, speed, running) {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      engineOsc.frequency.setTargetAtTime(52 + throttle * 88 + speed * 0.22, t, 0.08);
      engineGain.gain.setTargetAtTime(running ? 0.028 + throttle * 0.05 : 0, t, 0.1);
      windGain.gain.setTargetAtTime(Math.min(0.07, Math.max(0, (speed - 55)) * 0.0009), t, 0.15);
    },
    ringChime(centered) { tone(centered ? 1180 : 880, 0.32, 'sine', 0.18); tone(centered ? 1760 : 1320, 0.42, 'sine', 0.13, null, 0.07); },
    missBuzz() { tone(190, 0.25, 'square', 0.07, 140); },
    stallWarning() { tone(980, 0.14, 'square', 0.06); },
    podWhistle() { tone(1500, 0.7, 'sine', 0.08, 620); },
    podThump(good) { tone(good ? 320 : 130, 0.3, 'triangle', 0.2, 70); if (good) tone(960, 0.3, 'sine', 0.12, null, 0.08); },
    touchdownThud(hard) { tone(hard ? 70 : 95, 0.4, 'triangle', hard ? 0.3 : 0.18, 45); },
    crashNoise() { tone(160, 1.1, 'sawtooth', 0.26, 32); tone(60, 1.3, 'triangle', 0.3, 28); },
    click() { tone(660, 0.07, 'triangle', 0.1); },
  };
}
