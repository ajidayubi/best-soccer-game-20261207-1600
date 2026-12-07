// Dusk Derby: every sound is a tiny WebAudio synth — no files, no network.
// A kick is a low thump, a pass a short tick, a goal a crowd swell under a
// rising chime, and the whistle is two detuned square waves.
export function createAudio() {
  const audio = {
    ctx: null,
    muted: false,
    enabled: true,
  };

  audio.ensure = function ensure() {
    if (!audio.ctx) {
      try {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        audio.ctx = new Ctor();
      } catch {
        audio.enabled = false;
      }
    }
    if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
    return audio.ctx;
  };

  function tone(freq, dur, type, gain, slideTo) {
    if (!audio.enabled || audio.muted) return;
    const ctx = audio.ensure();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    amp.gain.setValueAtTime(gain, ctx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur + 0.02);
  }

  function noise(dur, gain, filterFreq) {
    if (!audio.enabled || audio.muted) return;
    const ctx = audio.ensure();
    if (!ctx) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, ctx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    src.connect(filter);
    filter.connect(amp);
    amp.connect(ctx.destination);
    src.start();
  }

  audio.kick = function kick() {
    tone(140, 0.09, 'sine', 0.5, 55);
    noise(0.05, 0.18, 900);
  };

  audio.pass = function pass() {
    tone(520, 0.06, 'triangle', 0.22, 700);
  };

  audio.shoot = function shoot() {
    noise(0.12, 0.3, 1600);
    tone(220, 0.14, 'sawtooth', 0.12, 440);
  };

  audio.save = function save() {
    tone(300, 0.12, 'triangle', 0.25, 180);
    noise(0.1, 0.2, 700);
  };

  audio.goal = function goal() {
    noise(1.4, 0.5, 1100);
    tone(523, 0.18, 'triangle', 0.22);
    setTimeout(() => tone(659, 0.18, 'triangle', 0.22), 140);
    setTimeout(() => tone(784, 0.32, 'triangle', 0.26), 280);
  };

  audio.whistle = function whistle(blasts = 1) {
    for (let i = 0; i < blasts; i++) {
      setTimeout(() => {
        tone(2350, 0.22, 'square', 0.07);
        tone(2480, 0.22, 'square', 0.05);
      }, i * 320);
    }
  };

  audio.click = function click() {
    tone(660, 0.05, 'triangle', 0.18);
  };

  return audio;
}
