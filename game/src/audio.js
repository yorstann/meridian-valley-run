// Procedural sound, no audio files: a wind bed that follows speed, an
// engine hum that follows throttle, and small chimes for rings, drops and
// landings. Everything is WebAudio oscillators and noise — offline by design.
export function createAudio() {
  let ctx = null;
  let windGain = null;
  let windSrc = null;
  let engineOsc = null;
  let engineGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      return false;
    }
    // Wind: looped noise through a low-pass filter.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    windSrc = ctx.createBufferSource();
    windSrc.buffer = buf;
    windSrc.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(filter).connect(windGain).connect(ctx.destination);
    windSrc.start();
    // Engine: two detuned saws through a low-pass.
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 62;
    const osc2 = ctx.createOscillator();
    osc2.type = 'sawtooth';
    osc2.frequency.value = 93;
    const ef = ctx.createBiquadFilter();
    ef.type = 'lowpass';
    ef.frequency.value = 320;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(ef);
    osc2.connect(ef);
    ef.connect(engineGain).connect(ctx.destination);
    engineOsc.start();
    osc2.start();
    return true;
  }

  function update(speed, throttle, airborne) {
    if (!ctx || muted) return;
    if (ctx.state === 'suspended') ctx.resume();
    const t = ctx.currentTime;
    windGain.gain.setTargetAtTime(airborne ? 0.02 + (speed / 96) * 0.09 : 0.008, t, 0.2);
    engineGain.gain.setTargetAtTime(0.015 + throttle * 0.05, t, 0.15);
    engineOsc.frequency.setTargetAtTime(52 + throttle * 70 + speed * 0.4, t, 0.1);
  }

  function chime(freqs, dur = 0.5) {
    if (!ctx || muted) return;
    ensure();
    const t0 = ctx.currentTime;
    freqs.forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t0 + i * 0.09);
      g.gain.linearRampToValueAtTime(0.12, t0 + i * 0.09 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + i * 0.09 + dur);
      o.connect(g).connect(ctx.destination);
      o.start(t0 + i * 0.09);
      o.stop(t0 + i * 0.09 + dur + 0.05);
    });
  }

  return {
    ensure,
    update,
    ring: () => chime([660, 880]),
    drop: () => chime([520, 660, 780]),
    land: () => chime([392, 523, 659], 0.8),
    crash: () => chime([180, 120], 0.6),
    toggleMute() {
      muted = !muted;
      if (ctx) {
        if (windGain) windGain.gain.value = 0;
        if (engineGain) engineGain.gain.value = 0;
      }
      return muted;
    },
  };
}
