// Som da ilha, todo sintetizado (sem arquivos de áudio): vento, cachoeira, passarinhos de dia,
// grilos à noite, notas suaves de fundo e os efeitos de quebrar/colocar bloco.
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];

export function createAudio() {
  let ctx = null, master = null, ducked = false, sfxBus = null, night = 0, on = false;
  let birdsGain, cricketsGain, windGain, waterGain, musicGain, timers = [];

  function noiseBuffer(sec, brown) {
    const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * sec), ctx.sampleRate);
    const d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
    }
    return b;
  }
  function loop(buf) { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s; }

  function build() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 1; sfxBus.connect(master);

    // eco suave para as notas e os pássaros
    const verb = ctx.createConvolver();
    const ir = ctx.createBuffer(2, ctx.sampleRate * 2.6, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3); }
    verb.buffer = ir;
    const verbGain = ctx.createGain(); verbGain.gain.value = 0.5;
    verb.connect(verbGain).connect(master);

    // vento: ruído grave que respira devagar
    windGain = ctx.createGain(); windGain.gain.value = 0.06;
    const wf = ctx.createBiquadFilter(); wf.type = 'lowpass'; wf.frequency.value = 380;
    loop(noiseBuffer(6, true)).connect(wf).connect(windGain).connect(master);
    const lfo = ctx.createOscillator(), lfoG = ctx.createGain();
    lfo.frequency.value = 0.07; lfoG.gain.value = 0.035;
    lfo.connect(lfoG).connect(windGain.gain); lfo.start();

    // cachoeira ao longe
    waterGain = ctx.createGain(); waterGain.gain.value = 0.018;
    const bf = ctx.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = 900; bf.Q.value = 0.4;
    loop(noiseBuffer(4, false)).connect(bf).connect(waterGain).connect(master);

    birdsGain = ctx.createGain(); birdsGain.connect(master); birdsGain.connect(verb);
    cricketsGain = ctx.createGain(); cricketsGain.connect(master);
    musicGain = ctx.createGain(); musicGain.gain.value = 0.11; musicGain.connect(master); musicGain.connect(verb);
    setNight(night);
  }

  function chirp() {
    const t = ctx.currentTime, n = 2 + Math.floor(Math.random() * 4), base = 2300 + Math.random() * 1600;
    for (let i = 0; i < n; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain(), s = t + i * (0.09 + Math.random() * 0.05);
      o.type = 'sine';
      o.frequency.setValueAtTime(base, s);
      o.frequency.exponentialRampToValueAtTime(base * (1.25 + Math.random() * 0.4), s + 0.05);
      o.frequency.exponentialRampToValueAtTime(base * 0.9, s + 0.08);
      g.gain.setValueAtTime(0.0001, s);
      g.gain.exponentialRampToValueAtTime(0.05, s + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, s + 0.09);
      o.connect(g).connect(birdsGain); o.start(s); o.stop(s + 0.1);
    }
  }
  function cricket() {
    const t = ctx.currentTime, f = 4200 + Math.random() * 600;
    for (let i = 0; i < 3; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain(), s = t + i * 0.055;
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, s);
      g.gain.exponentialRampToValueAtTime(0.018, s + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, s + 0.04);
      o.connect(g).connect(cricketsGain); o.start(s); o.stop(s + 0.05);
    }
  }
  function note() {
    const t = ctx.currentTime;
    const root = night > 0.5 ? 220 : 261.63; // lá à noite, dó de dia
    const f = root * Math.pow(2, PENTA[Math.floor(Math.random() * PENTA.length)] / 12);
    for (const [mult, vol] of [[1, 1], [2, 0.25], [3, 0.08]]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f * mult;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.5 * vol, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 3.2);
      o.connect(g).connect(musicGain); o.start(t); o.stop(t + 3.3);
    }
  }
  function schedule(fn, min, max, when) {
    const tick = () => {
      if (!on) return;
      if (!document.hidden && when()) fn();
      timers.push(setTimeout(tick, min + Math.random() * (max - min)));
    };
    timers.push(setTimeout(tick, min * Math.random()));
  }

  function setNight(n) {
    night = n;
    if (!ctx) return;
    const t = ctx.currentTime;
    birdsGain.gain.setTargetAtTime(Math.max(0, 1 - n * 1.6), t, 0.5);
    cricketsGain.gain.setTargetAtTime(Math.max(0, (n - 0.4) / 0.6), t, 0.5);
  }

  function setEnabled(v) {
    on = v;
    timers.forEach(clearTimeout); timers = [];
    if (!v) { if (ctx) master.gain.setTargetAtTime(0, ctx.currentTime, 0.15); return; }
    try {
      if (!ctx) build();
      ctx.resume();
      master.gain.setTargetAtTime(ducked ? 0.4 : 1, ctx.currentTime, 0.6);
      schedule(chirp, 1500, 5000, () => night < 0.6);
      schedule(cricket, 250, 900, () => night > 0.45);
      schedule(note, 1800, 4200, () => true);
    } catch (e) { on = false; }
  }

  function sfx(kind, name) {
    if (!on || !ctx) return;
    const now = ctx.currentTime;
    const len = kind === 'break' ? 0.16 : kind === 'step' ? 0.06 : 0.09;
    const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * len), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2.2);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const filt = ctx.createBiquadFilter(); filt.type = 'bandpass'; filt.Q.value = 0.9;
    filt.frequency.value = /Vidro|Cristal/.test(name) ? 3200 : /Pedra|Tijolo|Concreto|Ouro/.test(name) ? 1500 : /Tábuas|Tronco/.test(name) ? 800 : 520;
    const g = ctx.createGain(); g.gain.value = kind === 'break' ? 0.45 : kind === 'step' ? 0.09 : 0.3;
    src.connect(filt).connect(g).connect(sfxBus); src.start(now);
    if (kind === 'place') {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.frequency.setValueAtTime(170, now); o.frequency.exponentialRampToValueAtTime(70, now + 0.08);
      og.gain.setValueAtTime(0.35, now); og.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      o.connect(og).connect(sfxBus); o.start(now); o.stop(now + 0.12);
    }
  }

  // nota simples com subida ou descida de altura
  function tone(type, f0, f1, at, len, vol) {
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(sfxBus); o.start(t); o.stop(t + len + 0.02);
  }
  function hiss(f0, f1, len, vol, type = 'bandpass') {
    const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuffer(len, false); f.type = type; f.Q.value = 0.8;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f).connect(g).connect(sfxBus); s.start(t);
  }
  const FX = {
    jump: () => tone('sine', 260, 520, 0, 0.13, 0.12),
    whoosh: () => { hiss(300, 2600, 0.9, 0.35); tone('sine', 220, 880, 0, 0.7, 0.1); },
    gem: () => [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, i * 0.07, 0.45, 0.16)),
    win: () => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone('triangle', f, f, 0.35 + i * 0.12, 0.6, 0.18)),
    boom: () => { hiss(900, 90, 0.9, 0.5, 'lowpass'); tone('sine', 130, 40, 0, 0.5, 0.35); },
    photo: () => { hiss(4000, 3000, 0.04, 0.3); setTimeout(() => ctx && hiss(2500, 2000, 0.05, 0.3), 90); },
    ovelha: () => { for (let i = 0; i < 6; i++) tone('sawtooth', i % 2 ? 330 : 380, i % 2 ? 380 : 330, i * 0.07, 0.09, 0.05); },
    pato: () => { tone('sawtooth', 520, 330, 0, 0.12, 0.07); tone('sawtooth', 500, 310, 0.16, 0.13, 0.07); }
  };
  function fx(name) { if (on && ctx) FX[name]?.(); }
  // abaixa o ambiente enquanto o guia fala
  function duck(v) { ducked = v; if (on && ctx) master.gain.setTargetAtTime(v ? 0.4 : 1, ctx.currentTime, 0.2); }

  return { setEnabled, setNight, sfx, fx, duck, get on() { return on; } };
}
