'use strict';
// Bump Brawl - chiptune sound effects and a small original music loop, made with the Web Audio API (no files).
(function () {
  const BB = window.BB = window.BB || {};

  let ctx = null, master = null, sfxBus = null, musicBus = null, noiseBuf = null;
  let sfxVol = 0.5, musicVol = 0.25, musicOn = true;
  const last = {};

  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = 1; master.connect(ctx.destination);
      sfxBus = ctx.createGain(); sfxBus.gain.value = sfxVol; sfxBus.connect(master);
      musicBus = ctx.createGain(); musicBus.gain.value = musicVol; musicBus.connect(master);
      const len = Math.floor(ctx.sampleRate * 0.6);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
  } catch (e) { ctx = null; }

  function unlock() {
    if (!ctx) return;
    try { if (ctx.state === 'suspended') { const p = ctx.resume(); if (p && p.catch) p.catch(function () {}); } } catch (e) { /* ignore */ }
  }
  function ready() { return !!(ctx && ctx.state === 'running'); }

  function tone(freq, dur, o) {
    if (!ready()) return;
    o = o || {};
    try {
      const t0 = ctx.currentTime + (o.delay || 0);
      const osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = o.type || 'square';
      osc.frequency.setValueAtTime(freq, t0);
      if (o.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.slide), t0 + dur);
      const v = o.vol === undefined ? 0.18 : o.vol;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(v, t0 + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(o.bus || sfxBus);
      osc.start(t0); osc.stop(t0 + dur + 0.02);
    } catch (e) { /* ignore */ }
  }
  function noise(dur, o) {
    if (!ready() || !noiseBuf) return;
    o = o || {};
    try {
      const t0 = ctx.currentTime + (o.delay || 0);
      const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = noiseBuf;
      f.type = o.filter || 'lowpass'; f.frequency.value = o.freq || 1200;
      const v = o.vol === undefined ? 0.2 : o.vol;
      g.gain.setValueAtTime(v, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(sfxBus);
      src.start(t0); src.stop(t0 + dur + 0.02);
    } catch (e) { /* ignore */ }
  }
  // Don't stack the same sound many times in one instant.
  function gate(name, gap) {
    const now = ctx ? ctx.currentTime : 0;
    if (last[name] && now - last[name] < gap) return false;
    last[name] = now; return true;
  }

  const S = {
    jump: function () { if (gate('jump', 0.03)) tone(330, 0.14, { slide: 720, vol: 0.12 }); },
    land: function () { if (gate('land', 0.05)) noise(0.05, { freq: 500, vol: 0.08 }); },
    bump: function () { if (gate('bump', 0.04)) { tone(140, 0.09, { type: 'triangle', vol: 0.3 }); noise(0.06, { freq: 900, vol: 0.12 }); } },
    flip: function () { tone(520, 0.08, { vol: 0.14 }); tone(780, 0.1, { vol: 0.14, delay: 0.07 }); },
    kick: function () { tone(900, 0.18, { slide: 200, vol: 0.16 }); noise(0.08, { freq: 3000, filter: 'highpass', vol: 0.1 }); },
    stomp: function () { tone(220, 0.08, { vol: 0.2 }); tone(660, 0.12, { vol: 0.14, delay: 0.05, slide: 990 }); },
    bonk: function () { if (gate('bonk', 0.12)) tone(180, 0.07, { type: 'triangle', vol: 0.25, slide: 120 }); },
    hurt: function () { tone(600, 0.45, { slide: 90, vol: 0.18, type: 'sawtooth' }); },
    coin: function () { if (gate('coin', 0.03)) { tone(1320, 0.06, { vol: 0.1 }); tone(1760, 0.16, { vol: 0.1, delay: 0.06 }); } },
    star: function () { [784, 988, 1175, 1568].forEach(function (f, i) { tone(f, 0.12, { vol: 0.12, delay: i * 0.06 }); }); },
    starDrop: function () { tone(1175, 0.1, { vol: 0.12 }); tone(880, 0.1, { vol: 0.12, delay: 0.08 }); tone(660, 0.16, { vol: 0.12, delay: 0.16 }); },
    quake: function () { noise(0.7, { freq: 220, vol: 0.5 }); tone(70, 0.6, { type: 'triangle', vol: 0.4, slide: 35 }); },
    spark: function () { if (gate('spark', 0.05)) tone(1400, 0.1, { slide: 500, vol: 0.1, type: 'sawtooth' }); },
    powerup: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.08, { vol: 0.11, delay: i * 0.045 }); }); },
    spawn: function () { if (gate('spawn', 0.3)) tone(200, 0.2, { slide: 420, vol: 0.08, type: 'triangle' }); },
    pipe: function () { if (gate('pipe', 0.2)) tone(300, 0.2, { slide: 100, vol: 0.08, type: 'triangle' }); },
    ember: function () { if (gate('ember', 1)) noise(0.4, { freq: 600, vol: 0.12 }); },
    angry: function () { tone(160, 0.12, { type: 'sawtooth', vol: 0.12 }); tone(150, 0.14, { type: 'sawtooth', vol: 0.12, delay: 0.12 }); },
    tick: function () { tone(660, 0.06, { vol: 0.12 }); },
    go: function () { tone(990, 0.25, { vol: 0.14 }); },
    menu: function () { tone(880, 0.04, { vol: 0.08 }); },
    join: function () { tone(523, 0.07, { vol: 0.12 }); tone(784, 0.1, { vol: 0.12, delay: 0.07 }); },
    roundWin: function () { [523, 659, 784, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.14, { vol: 0.13, delay: i * 0.11 }); }); },
    matchWin: function () { [392, 523, 659, 784, 659, 784, 1047, 1047].forEach(function (f, i) { tone(f, 0.2, { vol: 0.13, delay: i * 0.14 }); }); }
  };

  // ---- Music: an original 8-bar loop (lead + bass + hats), scheduled ahead in small chunks. ----
  // Notes as semitones from A3 (220 Hz); null = rest. 8 steps per bar (eighth notes).
  const LEAD = [
    7, null, 10, 12, null, 10, 7, 5,   3, null, 5, 7, null, null, 3, null,
    7, null, 10, 12, 15, 14, 12, 10,   12, null, null, 10, 7, null, null, null,
    15, null, 14, 12, null, 10, 12, null, 10, null, 7, 5, 7, null, 10, null,
    12, 10, 7, 10, 12, 15, null, 14,   12, null, 10, null, 7, null, null, null
  ];
  const BASS = [
    -12, -12, -5, -12, -12, -12, -5, -12,  -9, -9, -2, -9, -9, -9, -2, -9,
    -12, -12, -5, -12, -14, -14, -7, -14,  -16, -16, -9, -16, -14, -14, -7, -14,
    -9, -9, -2, -9, -9, -9, -2, -9,       -7, -7, 0, -7, -7, -7, 0, -7,
    -12, -12, -5, -12, -14, -14, -7, -14,  -16, -16, -9, -16, -17, -17, -10, -17
  ];
  let musicTimer = null, nextTime = 0, step = 0, tempo = 150;
  function hz(n) { return 220 * Math.pow(2, n / 12); }
  function scheduleMusic() {
    if (!ready() || !musicOn) return;
    const stepDur = 60 / tempo / 2;
    if (nextTime < ctx.currentTime) nextTime = ctx.currentTime + 0.05;
    while (nextTime < ctx.currentTime + 0.4) {
      const i = step % LEAD.length;
      const d = nextTime - ctx.currentTime;
      if (LEAD[i] !== null) tone(hz(LEAD[i] + 12), stepDur * 0.9, { vol: 0.07, delay: d, bus: musicBus, type: 'square' });
      tone(hz(BASS[i]), stepDur * 0.8, { vol: 0.12, delay: d, bus: musicBus, type: 'triangle' });
      if (i % 2 === 1) {
        try {
          const t0 = nextTime, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
          src.buffer = noiseBuf; f.type = 'highpass'; f.frequency.value = 7000;
          g.gain.setValueAtTime(0.04, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.04);
          src.connect(f); f.connect(g); g.connect(musicBus); src.start(t0); src.stop(t0 + 0.05);
        } catch (e) { /* ignore */ }
      }
      nextTime += stepDur; step++;
    }
  }
  function startMusic(fast) {
    tempo = fast ? 175 : 150;
    if (musicTimer) return;
    step = 0; nextTime = 0;
    musicTimer = setInterval(scheduleMusic, 100);
  }
  function stopMusic() { if (musicTimer) { clearInterval(musicTimer); musicTimer = null; } }

  BB.Audio = {
    unlock: unlock,
    play: function (name) { if (S[name]) S[name](); },
    setVolumes: function (sfx, music) {
      sfxVol = Math.max(0, Math.min(1, Number(sfx) || 0));
      musicVol = Math.max(0, Math.min(1, Number(music) || 0));
      if (sfxBus) sfxBus.gain.value = sfxVol;
      if (musicBus) musicBus.gain.value = musicVol;
    },
    setMusicOn: function (on) { musicOn = !!on; if (!on) stopMusic(); },
    startMusic: function (fast) { if (musicOn) startMusic(fast); },
    stopMusic: stopMusic,
    setTempo: function (fast) { tempo = fast ? 175 : 150; }
  };
})();
