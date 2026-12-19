'use strict';
// Bump Brawl - drawing. The world is drawn as pixel art into a 512x288 buffer, scaled up to the screen;
// text and the HUD are drawn on top at full resolution.
(function () {
  const BB = window.BB = window.BB || {};
  const W = BB.W, H = BB.H, TS = BB.TS, COLS = BB.COLS, ROWS = BB.ROWS;
  let cv, ctx, buf, b, scale = 1, ox = 0, oy = 0;
  const bgCache = {};

  function init() {
    cv = document.getElementById('game');
    ctx = cv.getContext('2d');
    buf = document.createElement('canvas'); buf.width = W; buf.height = H;
    b = buf.getContext('2d');
    window.addEventListener('resize', resize);
    resize();
  }
  function resize() {
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.floor(window.innerWidth * dpr); cv.height = Math.floor(window.innerHeight * dpr);
    scale = Math.min(cv.width / W, cv.height / H);
    ox = Math.floor((cv.width - W * scale) / 2); oy = Math.floor((cv.height - H * scale) / 2);
  }

  // ---------- colour helpers ----------
  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, bl = n & 255;
    if (k < 0) { r *= 1 + k; g *= 1 + k; bl *= 1 + k; } else { r += (255 - r) * k; g += (255 - g) * k; bl += (255 - bl) * k; }
    return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (bl | 0) + ')';
  }
  function px(x, y, w, h, c) { b.fillStyle = c; b.fillRect(Math.round(x), Math.round(y), w, h); }

  // ---------- text (screen space, logical coordinates) ----------
  function text(str, x, y, size, color, align, outline) {
    ctx.save();
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
    ctx.font = 'bold ' + size + 'px "Trebuchet MS", "Segoe UI", Verdana, sans-serif';
    ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
    if (outline !== false) { ctx.lineWidth = Math.max(2, size / 5); ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineJoin = 'round'; ctx.strokeText(str, x, y); }
    ctx.fillStyle = color || '#fff'; ctx.fillText(str, x, y);
    ctx.restore();
  }
  function panel(x, y, w, h, a) {
    ctx.save(); ctx.setTransform(scale, 0, 0, scale, ox, oy);
    ctx.fillStyle = 'rgba(8,10,20,' + (a === undefined ? 0.75 : a) + ')';
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, 6); else ctx.rect(x, y, w, h); ctx.fill();
    ctx.restore();
  }

  // ---------- background per arena ----------
  function background(id) {
    if (bgCache[id]) return bgCache[id];
    const a = BB.ARENAS[id];
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, a.sky[0]); gr.addColorStop(1, a.sky[1]);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    let seed = 7; const rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    if (id === 'meadow') {
      for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(255,255,255,' + (0.3 + rnd() * 0.5) + ')'; g.fillRect(rnd() * W | 0, rnd() * 120 | 0, 1, 1); }
      g.fillStyle = '#24406a'; for (let x = 0; x < W; x += 2) { const h = 40 + Math.sin(x / 60) * 18 + Math.sin(x / 23) * 6; g.fillRect(x, H - 16 - h, 2, h); }
      g.fillStyle = '#1e3658'; for (let x = 0; x < W; x += 2) { const h = 22 + Math.sin(x / 41 + 2) * 10; g.fillRect(x, H - 16 - h, 2, h); }
      g.fillStyle = '#f4f0c8'; g.beginPath(); g.arc(420, 40, 14, 0, 7); g.fill();
    } else if (id === 'ice') {
      g.fillStyle = 'rgba(160,220,255,0.18)';
      for (let i = 0; i < 26; i++) { const x = rnd() * W, h = 8 + rnd() * 30; g.beginPath(); g.moveTo(x - 5, 0); g.lineTo(x + 5, 0); g.lineTo(x, h); g.fill(); }
      for (let i = 0; i < 60; i++) { g.fillStyle = 'rgba(200,240,255,' + rnd() * 0.5 + ')'; g.fillRect(rnd() * W | 0, rnd() * H | 0, 1, 1); }
      g.fillStyle = 'rgba(120,190,240,0.15)'; for (let i = 0; i < 6; i++) { const x = rnd() * W; g.beginPath(); g.moveTo(x - 40, H); g.lineTo(x, H - 90 - rnd() * 60); g.lineTo(x + 40, H); g.fill(); }
    } else if (id === 'lava') {
      const lg = g.createLinearGradient(0, H - 80, 0, H); lg.addColorStop(0, 'rgba(255,90,20,0)'); lg.addColorStop(1, 'rgba(255,90,20,0.35)');
      g.fillStyle = lg; g.fillRect(0, H - 80, W, 80);
      g.fillStyle = 'rgba(0,0,0,0.25)';
      for (let x = 0; x < W; x += 48) { g.fillRect(x + 10, 20, 6, H); g.fillRect(x, 60 + (x % 96), 48, 4); }
      for (let i = 0; i < 30; i++) { g.fillStyle = 'rgba(255,160,60,' + rnd() * 0.6 + ')'; g.fillRect(rnd() * W | 0, rnd() * H | 0, 1, 1); }
    } else {
      for (let y = 0; y < H; y += 24) { g.fillStyle = 'rgba(255,255,255,0.03)'; g.fillRect(0, y, W, 12); }
      for (let i = 0; i < 12; i++) { g.fillStyle = 'rgba(255,220,120,0.12)'; g.beginPath(); g.arc(rnd() * W, rnd() * H, 6 + rnd() * 14, 0, 7); g.fill(); }
    }
    bgCache[id] = c; return c;
  }

  // ---------- tiles ----------
  function drawTiles(G) {
    const a = G.arena, t = G.time;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const ch = G.grid[r][c];
      if (ch === '.') continue;
      const bt = G.bumpT[r][c] > 0 ? G.bumpT[r][c] : 0;
      const off = bt > 0 ? -Math.round(Math.sin((1 - bt / 0.18) * Math.PI) * 5) : 0;
      const x = c * TS, y = r * TS + off;
      if (ch === '=') {
        px(x, y, TS, TS, a.brick);
        px(x, y, TS, 1, shade(a.brick, 0.3));
        px(x, y + 7, TS, 1, a.brickDark); px(x, y + 15, TS, 1, a.brickDark);
        px(x + (r % 2 ? 4 : 11), y + 1, 1, 6, a.brickDark); px(x + (r % 2 ? 11 : 4), y + 8, 1, 7, a.brickDark);
      } else if (ch === '~') {
        px(x, y, TS, TS, a.brick); px(x, y, TS, 2, '#e8f8ff'); px(x, y + 14, TS, 2, a.brickDark);
        px(x + 3, y + 4, 2, 6, 'rgba(255,255,255,0.6)'); px(x + 6, y + 4, 1, 3, 'rgba(255,255,255,0.5)');
      } else if (ch === '#') {
        px(x, y, TS, TS, a.floorDark); px(x, y, TS, 4, a.floor); px(x, y + 4, TS, 1, shade(a.floor, -0.3));
        if ((c * 7) % 5 === 0) px(x + 5, y + 8, 2, 2, shade(a.floorDark, -0.3));
        if ((c * 3) % 4 === 0) px(x + 11, y + 11, 2, 2, shade(a.floorDark, 0.15));
      } else if (ch === 'Q') {
        const used = BB.T.quakeUses - G.quakeUses;
        const qc = G.qT > 0 ? '#fff' : '#7a4ae0';
        px(x, y, TS, TS, qc); px(x, y, TS, 2, '#b89aff'); px(x, y + 14, TS, 2, '#3a1a80');
        // zig-zag crack glyph
        const zx = [6, 9, 6, 9, 7];
        for (let i = 0; i < 5; i++) px(x + zx[i] - (c % 2 ? 2 : 0), y + 3 + i * 2, 3, 2, '#ffe14a');
        for (let i = 0; i < G.quakeUses; i++) px(x + 2 + i * 4 + (c % 2 ? 0 : 1), y + 12, 2, 1, '#fff');
        void used;
      } else if (ch === 'S') {
        const sq = (G.springT > 0 && G.springCol === c) ? 4 : 0;
        px(x, y + 10, TS, 6, '#4a4a5a');
        for (let i = 0; i < 3; i++) px(x + 3, y + 4 + sq / 2 + i * 2, 10, 1, '#c0c0d0');
        px(x + 1, y + 2 + sq, 14, 3, '#ff5a5a'); px(x + 1, y + 2 + sq, 14, 1, '#ff9a9a');
      } else if (ch === 'L') {
        px(x, y, TS, TS, '#c02a0a');
        const w1 = Math.sin(t * 3 + c) * 2;
        px(x, y + 2 + w1, TS, 3, '#ff7a1a'); px(x, y + 1 + w1, TS, 1, '#ffd04a');
        if ((c + Math.floor(t * 2)) % 5 === 0) px(x + 6, y - 2 + Math.sin(t * 5 + c) * 2, 3, 3, '#ffb03a');
      }
    }
    // vents (where critters come in and go out)
    drawVent(0, 3 * TS + 2, 1, G.pipeFx ? G.pipeFx[0] : 0);
    drawVent(W - 2 * TS, 3 * TS + 2, -1, G.pipeFx ? G.pipeFx[1] : 0);
    drawVent(0, 15 * TS + 4, 1, 0);
    drawVent(W - 2 * TS, 15 * TS + 4, -1, 0);
  }
  function drawVent(x, y, dir, fx) {
    const body = '#4a6a7a', light = '#7aa0b0', dark = '#2a3a4a';
    px(x, y, 2 * TS, 28, body); px(x, y, 2 * TS, 2, light); px(x, y + 26, 2 * TS, 2, dark);
    const mx = dir > 0 ? x + 2 * TS - 6 : x;
    px(mx, y - 2, 6, 32, '#5a8090'); px(mx, y - 2, 6, 2, light);
    for (let i = 0; i < 4; i++) px(x + (dir > 0 ? 3 : 9), y + 5 + i * 5, 18, 2, dark);
    if (fx > 0) { b.fillStyle = 'rgba(255,255,255,' + fx + ')'; b.fillRect(mx - 2, y, 10, 28); }
  }

  // ---------- characters ----------
  function drawChar(f, x, y, opt) {
    opt = opt || {};
    const col = opt.color, dk = shade(col, -0.35), lt = shade(col, 0.45);
    const face = opt.face || 1;
    b.save();
    b.translate(Math.round(x) + 7, Math.round(y));
    if (face < 0) b.scale(-1, 1);
    if (opt.upside) { b.translate(0, 16); b.scale(1, -1); }
    let sy = 0, sx = 0;
    if (opt.squash) { b.translate(0, 16); b.scale(1.25, 0.7); b.translate(0, -16); }
    b.translate(-7, 0);
    const P = function (a, c2, w, h, cc) { b.fillStyle = cc; b.fillRect(a + sx, c2 + sy, w, h); };
    const walk = opt.walk || 0;
    const id = f.char;
    // tail / back bits
    if (id === 'fox') { P(-3, 8, 3, 3, col); P(-4, 9, 2, 3, col); P(-5, 10, 2, 2, '#fff'); }
    if (id === 'bunny') { P(-1, 10, 2, 3, '#fff'); }
    if (id === 'bear') { P(-1, 10, 2, 2, dk); }
    // ears / top
    if (id === 'fox') { P(2, 1, 2, 3, col); P(3, 0, 1, 1, col); P(8, 1, 2, 3, col); P(9, 0, 1, 1, col); P(3, 2, 1, 2, dk); P(9, 2, 1, 2, dk); }
    if (id === 'bear') { P(1, 2, 3, 3, col); P(9, 2, 3, 3, col); P(2, 3, 1, 1, dk); P(10, 3, 1, 1, dk); }
    if (id === 'bunny') { const fl = opt.air ? 1 : 0; P(3, -4 + fl, 2, 8, col); P(8, -4 + fl, 2, 8, col); P(4, -3 + fl, 1, 6, '#ffb0d0'); P(9, -3 + fl, 1, 6, '#ffb0d0'); }
    // body
    P(2, 4, 10, 1, col); P(1, 5, 12, 8, col); P(2, 13, 10, 1, col);
    P(4, 9, 7, 4, lt);
    // frog eyes on top, others regular eyes
    if (id === 'frog') {
      P(3, 1, 4, 4, col); P(8, 1, 4, 4, col); P(4, 2, 3, 2, '#fff'); P(9, 2, 3, 2, '#fff');
      P(6, 2, 1, 2, '#111'); P(11, 2, 1, 2, '#111');
      P(5, 8, 8, 1, dk);
    } else {
      P(7, 5, 2, 3, '#fff'); P(10, 5, 2, 3, '#fff'); P(8, 6, 1, 2, '#111'); P(11, 6, 1, 2, '#111');
      if (id === 'fox') { P(10, 8, 4, 2, '#fff'); P(13, 8, 1, 1, '#111'); }
      if (id === 'bear') { P(10, 8, 3, 2, lt); P(12, 8, 1, 1, '#111'); }
      if (id === 'bunny') { P(11, 8, 2, 1, '#ff8ab0'); P(9, 10, 1, 1, '#fff'); }
    }
    if (opt.dizzy) { P(7, 6, 2, 1, '#111'); P(10, 6, 2, 1, '#111'); }
    // feet
    const f1 = walk ? Math.round(Math.sin(walk) * 1.5) : 0;
    P(2 + f1, 14, 4, 2, dk); P(8 - f1, 14, 4, 2, dk);
    // little arm
    if (opt.air) P(11, 6, 2, 2, dk); else P(5 + f1, 10, 2, 2, dk);
    b.restore();
  }

  function drawFighter(G, f) {
    if (f.state === 'ko') {
      for (const s of [0, -W, W]) drawChar(f, f.x - 1 + s, f.y - 1, { color: BB.pcolor(f.id), face: f.face, upside: true });
      return;
    }
    if (f.invuln > 0 && f.state !== 'cloud' && Math.floor(G.time * 14) % 2 === 0) return;
    const opt = { color: BB.pcolor(f.id), face: f.face, air: !f.onGround, walk: f.onGround && Math.abs(f.vx) > 10 ? f.anim * 14 : 0,
      squash: f.squash > 0 && f.stun > 0 ? true : (f.squash > 0.05), dizzy: f.stun > 0 };
    for (const s of [0, -W, W]) {
      const x = f.x - 1 + s;
      if (x < -20 || x > W + 4) continue;
      if (f.state === 'cloud') {
        b.fillStyle = 'rgba(255,255,255,0.9)';
        b.beginPath(); b.ellipse(x + 7, f.y + 17, 13, 4, 0, 0, 7); b.fill();
        b.beginPath(); b.ellipse(x + 2, f.y + 15, 6, 4, 0, 0, 7); b.ellipse(x + 12, f.y + 15, 6, 4, 0, 0, 7); b.fill();
      }
      drawChar(f, x, f.y - 1, opt);
      // player marker
      b.fillStyle = BB.pcolor(f.id);
      b.fillRect(Math.round(x) + 5, Math.round(f.y) - 9 - (f.char === 'bunny' ? 4 : 0), 4, 2);
      b.fillRect(Math.round(x) + 6, Math.round(f.y) - 7 - (f.char === 'bunny' ? 4 : 0), 2, 1);
      if (f.stun > 0) {
        for (let k = 0; k < 3; k++) {
          const a = G.time * 6 + k * 2.1;
          px(x + 7 + Math.cos(a) * 8, f.y - 4 + Math.sin(a) * 2, 2, 2, '#ffe14a');
        }
      }
      if (f.sparks > 0) for (let k = 0; k < f.sparks; k++) px(x + 2 + k * 4, f.y + 17, 2, 2, '#9ff');
    }
  }

  // ---------- critters ----------
  const MADCOL = { beetle: ['#5ac85a', '#ffa03a', '#ff4a4a'], thorn: ['#a05ae0', '#e05aa0', '#ff3a3a'], hopper: ['#e8d84a', '#ff9a3a', '#ff4a4a'] };
  function drawCritter(G, cr) {
    if (cr.state === 'pipe') return;
    const cols = MADCOL[cr.kind];
    const col = cols[cr.mad] || cols[0], dk = shade(col, -0.4);
    for (const s of [0, -W, W]) {
      const x0 = Math.round(cr.x + s), y0 = Math.round(cr.y);
      if (x0 < -20 || x0 > W + 4) continue;
      b.save();
      b.translate(x0 + 7, y0);
      if (cr.dir < 0) b.scale(-1, 1);
      let flip = cr.state === 'flipped' || cr.state === 'dead';
      if (flip) { b.translate(0, 12); b.scale(1, -1); }
      if (cr.state === 'flipped' && cr.flipT < 1.5 && Math.floor(G.time * 12) % 2) b.translate(1, 0);
      if (cr.emerge > 0) b.globalAlpha = 1 - cr.emerge;
      b.translate(-7, 0);
      const P = function (a, c2, w, h, cc) { b.fillStyle = cc; b.fillRect(a, c2, w, h); };
      const lg = Math.floor(cr.anim * (flip ? 14 : 8)) % 2;
      if (cr.kind === 'beetle') {
        P(3, 1, 8, 1, col); P(1, 2, 12, 6, col); P(2, 8, 10, 1, dk);
        P(4, 3, 2, 2, shade(col, 0.4)); P(8, 4, 2, 2, shade(col, 0.4));
        P(11, 5, 3, 3, dk); P(12, 5, 1, 1, '#fff');
        P(2 + lg, 9, 2, 3, '#222'); P(6 - lg, 9, 2, 3, '#222'); P(10 + lg, 9, 2, 3, '#222');
      } else if (cr.kind === 'thorn') {
        P(2, 3, 10, 6, col); P(3, 9, 8, 1, dk);
        for (let i = 0; i < 4; i++) { P(2 + i * 3, 1, 2, 2, '#eee'); P(3 + i * 3, 0, 1, 1, '#fff'); }
        P(11, 4, 3, 4, dk); P(12, 5, 1, 1, cr.cracked ? '#ff3a3a' : '#fff');
        if (cr.cracked) { P(5, 4, 1, 3, '#222'); P(6, 6, 2, 1, '#222'); }
        P(2 + lg, 10, 2, 2, '#222'); P(6 - lg, 10, 2, 2, '#222'); P(10 + lg, 10, 2, 2, '#222');
      } else {
        const wf = Math.floor(cr.anim * 16) % 2;
        P(3, 4, 8, 5, col); P(4, 9, 6, 1, dk); P(10, 4, 3, 3, dk); P(11, 4, 1, 1, '#fff');
        P(4, 4, 6, 1, dk);
        if (!cr.onGround || wf) { P(2, 0, 5, 3, 'rgba(220,240,255,0.8)'); P(7, 0, 4, 3, 'rgba(220,240,255,0.6)'); }
        else { P(1, 2, 5, 2, 'rgba(220,240,255,0.8)'); }
        P(3 + lg, 10, 1, 2, '#222'); P(8 - lg, 10, 1, 2, '#222');
      }
      b.restore();
    }
  }

  // ---------- items ----------
  function starPath(cx, cy, r1, r2) {
    b.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? r2 : r1;
      b.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    b.closePath();
  }
  function drawItem(G, it) {
    if (it.life !== undefined && it.life < 2 && Math.floor(G.time * 10) % 2) return;
    for (const s of [0, -W, W]) {
      const x = it.x + s;
      if (x < -20 || x > W + 4) continue;
      if (it.kind === 'star') {
        const hoverY = it.loose ? 0 : Math.sin(it.t * 3) * 2;
        const sc = it.appear > 0 ? 1 - it.appear / 0.6 : 1;
        const cx = x + 6, cy = it.y + 6 + hoverY;
        if (!it.loose) { b.fillStyle = 'rgba(255,225,74,0.18)'; b.beginPath(); b.arc(cx, cy, 11 + Math.sin(it.t * 5), 0, 7); b.fill(); }
        starPath(cx, cy, 7.5 * sc, 3.5 * sc); b.fillStyle = '#ffe14a'; b.fill(); b.strokeStyle = '#c89a1a'; b.lineWidth = 1; b.stroke();
        px(cx - 2, cy - 1, 1, 2, '#3a2a00'); px(cx + 1, cy - 1, 1, 2, '#3a2a00');
      } else if (it.kind === 'coin') {
        const wd = Math.abs(Math.cos(it.t * 6)) * 4 + 1;
        b.fillStyle = '#ffd23a'; b.beginPath(); b.ellipse(x + 5, it.y + 5, wd, 5, 0, 0, 7); b.fill();
        b.fillStyle = '#fff6b0'; b.fillRect(Math.round(x + 4), Math.round(it.y + 2), 1, 4);
      } else if (it.kind === 'jar') {
        const hoverY = Math.sin(it.t * 3) * 2, y = it.y + hoverY;
        px(x + 1, y + 3, 10, 9, 'rgba(180,230,255,0.55)'); px(x + 3, y, 6, 3, '#a0703a');
        const sp = Math.floor(it.t * 10) % 3;
        px(x + 4, y + 5 + sp, 4, 4, '#9ff'); px(x + 5, y + 6 + sp, 2, 2, '#fff');
      }
    }
  }

  // ---------- world ----------
  function drawWorld(G) {
    b.setTransform(1, 0, 0, 1, 0, 0);
    let sx = 0, sy = 0;
    if (G.shake > 0) { const k = Math.min(1, G.shake * 4) * 3 * BB.T.screenShake; sx = (Math.random() - 0.5) * k; sy = (Math.random() - 0.5) * k; }
    b.drawImage(background(G.arenaId), 0, 0);
    b.setTransform(1, 0, 0, 1, Math.round(sx), Math.round(sy));
    drawTiles(G);
    for (const it of G.items) drawItem(G, it);
    for (const cr of G.critters) drawCritter(G, cr);
    for (const f of G.f) drawFighter(G, f);
    for (const s of G.sparks) {
      for (const o of [0, -W, W]) { px(s.x + o + 1, s.y + 1, 6, 6, '#5ff'); px(s.x + o + 2, s.y + 2, 3, 3, '#fff'); }
    }
    for (const e of G.embers) {
      const fl = Math.sin(G.time * 30) * 1.5;
      for (const o of [0, -W, W]) {
        b.fillStyle = 'rgba(255,120,30,0.35)'; b.beginPath(); b.arc(e.x + o, e.y, 9 + fl, 0, 7); b.fill();
        b.fillStyle = '#ff7a1a'; b.beginPath(); b.arc(e.x + o, e.y, 6, 0, 7); b.fill();
        b.fillStyle = '#ffe07a'; b.beginPath(); b.arc(e.x + o - e.dir, e.y, 3, 0, 7); b.fill();
      }
    }
    for (const p of G.parts) { b.globalAlpha = Math.min(1, p.t * 3); px(p.x, p.y, 2, 2, p.c); }
    b.globalAlpha = 1;
    b.setTransform(1, 0, 0, 1, 0, 0);
  }

  function blit() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(buf, ox, oy, W * scale, H * scale);
  }

  // ---------- HUD ----------
  function hud(G) {
    const n = G.f.length;
    const slotW = 118, gap = 6, total = n * slotW + (n - 1) * gap;
    let x0 = (W - total) / 2;
    for (const f of G.f) {
      const col = BB.pcolor(f.id);
      panel(x0, 2, slotW, 21, 0.6);
      ctx.save(); ctx.setTransform(scale, 0, 0, scale, ox, oy); ctx.fillStyle = col; ctx.fillRect(x0, 2, 3, 21); ctx.restore();
      text(f.name + (f.cpu ? ' (CPU)' : ' P' + (f.id + 1)), x0 + 7, 8, 6.5, col, 'left');
      text(String(G.scores[f.id]), x0 + slotW - 5, 8, 7.5, '#fff', 'right');
      // stars
      for (let i = 0; i < G.starsToWin; i++) {
        const sx = x0 + 9 + i * (G.starsToWin > 7 ? 7.5 : 9.5);
        text('★', sx, 17.5, 8, i < f.stars ? '#ffe14a' : 'rgba(255,255,255,0.18)', 'center', false);
      }
      text('●' + f.coins + '/' + BB.T.coinsPerStar, x0 + slotW - 5, 17.5, 6, '#ffd23a', 'right', false);
      x0 += slotW + gap;
    }
    const endless = BB.game.scoringEndless();
    const mid = endless ? 'ROUND ' + G.round : 'ROUND ' + G.round + ' · FIRST TO ' + BB.T.pointsToWin;
    text(mid + '  ·  ' + G.arena.name, W / 2, H - 5, 6, 'rgba(255,255,255,0.75)');
    if (G.rush && G.phase === 'fight') text('STAR RUSH', W / 2, 30, 8, Math.floor(G.time * 4) % 2 ? '#ffe14a' : '#fff');
    for (const p of G.popups) {
      ctx.globalAlpha = Math.min(1, p.t * 2);
      text(p.text, BB.wrapX(p.x), p.y, 7, p.c);
      ctx.globalAlpha = 1;
    }
    if (G.phase === 'countdown') {
      const k = Math.ceil(G.phaseT - 0.6);
      const label = k > 0 ? String(k) : 'GO!';
      text(label, W / 2, H / 2 - 10, 40, '#fff');
      text('FIRST TO ' + G.starsToWin + ' STARS', W / 2, H / 2 + 22, 10, '#ffe14a');
      if (G.round === 1) text('Stomp rivals to steal stars · bump critters from below, then kick them', W / 2, H / 2 + 38, 7, '#ddd');
    } else if (G.phaseT > 0 && G.phase === 'fight' && G.fightT < 0.8) {
      text('GO!', W / 2, H / 2 - 10, 40 + G.fightT * 20, 'rgba(255,255,255,' + (1 - G.fightT / 0.8) + ')');
    }
    if (G.phase === 'result' && G.scene !== 'over') {
      const w = G.byId[G.roundWinner];
      panel(W / 2 - 150, H / 2 - 34, 300, 64, 0.8);
      text(w.name + ' WINS THE ROUND!', W / 2, H / 2 - 16, 16, BB.pcolor(w.id));
      const parts = G.f.map(function (f) { return f.name + ' ' + G.scores[f.id]; }).join('   ');
      text(parts, W / 2, H / 2 + 10, 8, '#fff');
      if (G.matchWinner >= 0) text('MATCH POINT REACHED', W / 2, H / 2 + 22, 7, '#ffe14a');
    }
    if (G.paused) {
      panel(W / 2 - 110, H / 2 - 44, 220, 88, 0.85);
      text('PAUSED', W / 2, H / 2 - 24, 18, '#fff');
      text('A / Start: resume', W / 2, H / 2 + 2, 8, '#ddd');
      text('Y: restart match   B: title', W / 2, H / 2 + 16, 8, '#ddd');
      text(BB.game.scoringEndless() ? 'Scoring: ENDLESS' : 'Scoring: FIRST TO ' + BB.T.pointsToWin, W / 2, H / 2 + 32, 7, '#aaa');
    }
  }

  function overScreen(G) {
    const w = G.byId[G.matchWinner];
    panel(W / 2 - 170, 50, 340, 190, 0.88);
    text('★ ' + w.name + ' WINS THE MATCH! ★', W / 2, 74, 16, BB.pcolor(w.id));
    let y = 104;
    text('ROUNDS   STOMPS   STEALS   KICKS   BUMPS', W / 2 + 30, y, 7, '#aaa');
    for (const f of G.f) {
      y += 18;
      const s = f.stats;
      text(f.name, W / 2 - 150, y, 8, BB.pcolor(f.id), 'left');
      text([G.scores[f.id], s.stomps, s.stolen, s.kicks, s.bumps].map(function (v) { return String(v).padStart(3, ' '); }).join('      '), W / 2 + 30, y, 8, '#fff');
    }
    if ((G.overT || 0) > 1) text('A: play again     B: title', W / 2, 222, 9, '#ffe14a');
  }

  // ---------- title ----------
  function titleScreen(G) {
    b.setTransform(1, 0, 0, 1, 0, 0);
    b.drawImage(background('meadow'), 0, 0);
    // floor strip and a few bricks for flavour
    const a = BB.ARENAS.meadow;
    for (let c = 0; c < COLS; c++) { px(c * TS, H - 16, TS, 16, a.floorDark); px(c * TS, H - 16, TS, 4, a.floor); }
    // character cards
    const t = G.time;
    for (let i = 0; i < 4; i++) {
      const pl = G.players[i];
      const cx = 64 + i * 128;
      const fake = { char: BB.CHARS[i].id };
      const hop = pl ? Math.abs(Math.sin(t * 4 + i)) * 6 : 0;
      b.save(); b.translate(cx - 14, 150 - hop); b.scale(2, 2);
      drawChar(fake, 0, 0, { color: BB.pcolor(i), face: i < 2 ? 1 : -1, walk: pl ? t * 10 : 0, air: hop > 3 });
      b.restore();
    }
    // a couple of critters wandering along the floor
    for (let k = 0; k < 3; k++) {
      const x = ((t * 30 + k * 180) % (W + 40)) - 20;
      drawCritter(G, { kind: ['beetle', 'thorn', 'hopper'][k], x: x, y: H - 28, dir: 1, state: 'walk', mad: 0, anim: t + k, onGround: true, emerge: 0 });
    }
    blit();
    text('BUMP BRAWL', W / 2 + 2, 30, 34, '#7a2a00', 'center', false);
    text('BUMP BRAWL', W / 2, 28, 34, '#ffe14a');
    text('Stomp, bump and steal stars on a wraparound screen', W / 2, 52, 8, '#fff');
    for (let i = 0; i < 4; i++) {
      const pl = G.players[i], cx = 64 + i * 128;
      text(BB.CHARS[i].name, cx, 128, 9, BB.pcolor(i));
      let st;
      if (pl && pl.type === 'pad') st = 'P' + (i + 1) + ' READY';
      else if (pl && pl.type === 'kbd') st = 'P' + (i + 1) + ' KEYS';
      else st = 'A: JOIN';
      text(st, cx, 192, 8, pl ? '#7dff7a' : 'rgba(255,255,255,' + (0.5 + 0.4 * Math.sin(t * 4)) + ')');
    }
    // settings
    panel(W / 2 - 120, 200, 240, 74, 0.75);
    const M = BB.MENU;
    for (let k = 0; k < M.length; k++) {
      const m = M[k], y = 208 + k * 10.5, sel = k === G.menuRow;
      let v = G.settings[m.id];
      if (m.id === 'music') v = v ? 'ON' : 'OFF';
      else if (m.id === 'arena') v = v === 'random' ? 'RANDOM' : BB.ARENAS[v].name;
      else v = String(v).toUpperCase();
      text((sel ? '▶ ' : '') + m.label, W / 2 - 110, y, 7.5, sel ? '#ffe14a' : '#ccc', 'left');
      text((sel ? '◀ ' : '') + v + (sel ? ' ▶' : ''), W / 2 + 110, y, 7.5, sel ? '#ffe14a' : '#fff', 'right');
    }
    const humans = G.players.filter(function (p) { return p && p.type !== 'cpu'; }).length;
    text(humans ? 'START: play' : 'Press A on a controller to join', W / 2, 282, 8, humans ? '#7dff7a' : '#fff');
    text('Move: stick  ·  Jump: A (hold = higher)  ·  Run / throw spark: B or X', W / 2, 61, 6.5, '#bcd');
  }

  function draw(G) {
    if (!ctx) return;
    if (G.scene === 'title') { titleScreen(G); return; }
    drawWorld(G);
    blit();
    hud(G);
    if (G.scene === 'over') overScreen(G);
  }

  BB.Render = { init: init, draw: draw, drawChar: drawChar };
})();
