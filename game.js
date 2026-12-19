'use strict';
// Bump Brawl - rules, physics, critters, items, rounds, title menu, hooks.
// Single-screen platform battle: bump platforms from below, stomp rivals to steal their stars, kick flipped
// critters for coins, first to N stars takes the round. Screen edges wrap around.
(function () {
  const BB = window.BB = window.BB || {};
  const W = 512, H = 288, TS = 16, COLS = 32, ROWS = 18;
  BB.W = W; BB.H = H; BB.TS = TS; BB.COLS = COLS; BB.ROWS = ROWS;

  function scoringEndless() {
    try { return localStorage.getItem('tvgames.scoring') !== 'match'; } catch (e) { return true; }
  }

  // ---------------- tuning ----------------
  const DEF = {
    gravity: 1150, jumpVel: 430, jumpCut: 0.45, maxFall: 430, walkSpeed: 105, runSpeed: 160,
    groundAccel: 950, airAccel: 620, friction: 1100, iceAccel: 260, iceFriction: 140, springVel: 600,
    coyoteTime: 0.08, jumpBuffer: 0.12,
    starsToWin: 5, pointsToWin: 3, coinsPerStar: 5,
    starSpawnDelay: 4, starRushTime: 100, starRushDelay: 1.5,
    stompStun: 1.0, stompImmune: 1.3, bumpStun: 1.5, quakeStun: 1.2, quakeUses: 3,
    hurtInvuln: 2.0, koTime: 1.1, cloudTime: 2.5,
    critterSpawnDelay: 4.5, critterMaxStart: 3, critterMaxEnd: 6, critterRampTime: 90,
    critterSpeed: 34, critterMadBoost: 0.45, flipTime: 6.5, hopperChance: 0.3, thornChance: 0.3, thornStart: 15, hopperStart: 0,
    coinInterval: 9, sparkInterval: 22, sparkThrows: 3, sparkSpeed: 210,
    emberStart: 35, emberInterval: 22, emberSpeed: 55,
    countdownSeconds: 2, roundResultTime: 3.2,
    screenShake: 1, sfxVolume: 0.5, musicVolume: 0.25,
    colorP1: '#ff8a3d', colorP2: '#3dd6ff', colorP3: '#7de85a', colorP4: '#ff6fbf',
    cpuCount: 1, cpuLevel: 'normal', arena: 'random', critters: 'normal', music: true,
    cpuSkillEasy: 0.25, cpuSkillNormal: 0.55, cpuSkillHard: 0.9
  };
  const T = BB.T = Object.assign({}, DEF);
  function loadTuning(first) {
    return fetch('tuning.json?t=' + Date.now()).then(function (r) { return r.json(); }).then(function (j) {
      for (const k in j) if (k in DEF) T[k] = j[k];
      if (first) applyDefaults();
      if (BB.Audio) { BB.Audio.setVolumes(T.sfxVolume, T.musicVolume); }
    }).catch(function () { if (first) applyDefaults(); });
  }

  // ---------------- arenas (32 x 18 tiles) ----------------
  // . empty  = brick (bump from below)  ~ ice brick  # solid floor  Q quake block  S spring  L lava
  const E = '................................';
  function arena(rows5, rows9, rows13, floor) {
    const r = [];
    for (let i = 0; i < ROWS; i++) r.push(E);
    r[5] = rows5; r[9] = rows9; r[13] = rows13; r[17] = floor;
    return r;
  }
  const ARENAS = {
    meadow: { name: 'MEADOW', sky: ['#1b2a4a', '#2e4f7a'], brick: '#c8743a', brickDark: '#8a4a22', floor: '#5a8a3a', floorDark: '#3a5a26',
      map: arena('===========..........===========', '====.....==============.....====', '============...QQ...============', '################################'),
      spawns: [[72, 272], [440, 272], [184, 272], [328, 272]] },
    ice: { name: 'ICE CAVERN', sky: ['#0f1e33', '#28507a'], brick: '#7fd4ff', brickDark: '#3a8ab8', floor: '#d8f0ff', floorDark: '#8ab8d8',
      map: arena('==========............==========', '......~~~~~~~~~~~~~~~~~~~~......', '~~~~~~~~~~.....QQ.....~~~~~~~~~~', '################################'),
      spawns: [[72, 272], [440, 272], [184, 272], [328, 272]] },
    lava: { name: 'LAVA WORKS', sky: ['#1a0d12', '#4a1a1a'], brick: '#8a8a9a', brickDark: '#4a4a5a', floor: '#6a5a5a', floorDark: '#3a2e2e',
      map: arena('====......====....====......====', '===========....QQ....===========', '......====================......', '#########LLLLLLLLLLLLLL#########'),
      spawns: [[56, 272], [456, 272], [200, 208], [312, 208]] },
    bounce: { name: 'BOUNCE HALL', sky: ['#24123a', '#4a2a6a'], brick: '#e0b040', brickDark: '#9a7020', floor: '#7a5aa0', floorDark: '#4a3466',
      map: arena('=========..............=========', '..........============..........', '========.......QQ.......========', '####S######################S####'),
      spawns: [[104, 272], [408, 272], [184, 272], [328, 272]] }
  };
  const ARENA_IDS = ['meadow', 'ice', 'lava', 'bounce'];
  BB.ARENAS = ARENAS;

  // ---------------- characters ----------------
  const CHARS = [
    { id: 'fox', name: 'FENNEL' }, { id: 'bear', name: 'BRUNO' }, { id: 'frog', name: 'MOSS' }, { id: 'bunny', name: 'CLOVER' }
  ];
  BB.CHARS = CHARS;
  function pcolor(i) { return T['colorP' + (i + 1)] || '#fff'; }
  BB.pcolor = pcolor;

  // ---------------- state ----------------
  const CPU_LEVELS = ['easy', 'normal', 'hard', 'mixed'];
  const CRITTER_LEVELS = ['few', 'normal', 'lots'];
  const STAR_OPTS = [3, 5, 7, 10];
  const G = BB.G = {
    scene: 'title', phase: 'countdown', paused: false, round: 0, time: 0, phaseT: 0, fightT: 0,
    players: [null, null, null, null],   // slots: { type: 'pad'|'kbd'|'cpu', pad, kbd, level }
    settings: { cpus: 1, level: 'normal', arena: 'random', stars: 5, critters: 'normal', music: true },
    menuRow: 0, scores: [0, 0, 0, 0], f: [], critters: [], items: [], sparks: [], embers: [], parts: [], popups: [],
    grid: [], bumpT: [], quakeUses: 0, shake: 0, arenaId: 'meadow', arena: null, roundWinner: -1, matchWinner: -1,
    timers: {}, endless: true, rush: false, stats: null
  };

  function applyDefaults() {
    const s = G.settings;
    s.cpus = Math.max(0, Math.min(3, T.cpuCount | 0));
    s.level = CPU_LEVELS.indexOf(T.cpuLevel) >= 0 ? T.cpuLevel : 'normal';
    s.arena = (T.arena === 'random' || ARENAS[T.arena]) ? T.arena : 'random';
    s.stars = STAR_OPTS.indexOf(T.starsToWin) >= 0 ? T.starsToWin : 5;
    s.critters = CRITTER_LEVELS.indexOf(T.critters) >= 0 ? T.critters : 'normal';
    s.music = T.music !== false;
  }

  // ---------------- tiles ----------------
  function wrapCol(c) { return ((c % COLS) + COLS) % COLS; }
  function wrapX(x) { return ((x % W) + W) % W; }
  function tileAt(c, r) { if (r < 0 || r >= ROWS) return '.'; return G.grid[r][wrapCol(c)]; }
  function solid(ch) { return ch === '=' || ch === '#' || ch === '~' || ch === 'Q' || ch === 'S'; }
  function solidAt(c, r) { return solid(tileAt(c, r)); }
  function bumpable(ch) { return ch === '=' || ch === '~' || ch === 'Q'; }
  BB.tileAt = tileAt; BB.solidAt = solidAt; BB.wrapX = wrapX;

  // shortest signed horizontal distance from a to b on the wrapping screen
  function dxWrap(a, b) { let d = b - a; if (d > W / 2) d -= W; if (d < -W / 2) d += W; return d; }
  BB.dxWrap = dxWrap;
  function overlap(a, b) {
    if (a.y >= b.y + b.h || b.y >= a.y + a.h) return false;
    return Math.abs(dxWrap(a.x + a.w / 2, b.x + b.w / 2)) < (a.w + b.w) / 2;
  }
  BB.overlap = overlap;
  function spanOverlap(x0, x1, y0, y1) {
    for (let s = -W; s <= W; s += W) if (x0 < y1 + s && y0 + s < x1) return true;
    return false;
  }

  // Move a body {x,y,w,h,vx,vy} through the tiles. Sets onGround, groundRow, hitWall, headHit.
  function moveBody(b, dt) {
    b.hitWall = false; b.headHit = null;
    // X
    b.x += b.vx * dt;
    let r0 = Math.floor(b.y / TS), r1 = Math.floor((b.y + b.h - 1) / TS);
    let c0 = Math.floor(b.x / TS), c1 = Math.floor((b.x + b.w - 1) / TS);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      if (!solidAt(c, r)) continue;
      if (b.vx > 0) b.x = c * TS - b.w; else if (b.vx < 0) b.x = (c + 1) * TS;
      else { const mid = b.x + b.w / 2; b.x = mid < c * TS + TS / 2 ? c * TS - b.w : (c + 1) * TS; }
      b.hitWall = true; b.vx = 0;
      c0 = Math.floor(b.x / TS); c1 = Math.floor((b.x + b.w - 1) / TS);
    }
    b.x = wrapX(b.x);
    // Y
    const wasGround = b.onGround;
    b.onGround = false;
    b.y += b.vy * dt;
    c0 = Math.floor(b.x / TS); c1 = Math.floor((b.x + b.w - 1) / TS);
    if (b.vy > 0) {
      const r = Math.floor((b.y + b.h - 0.001) / TS);
      for (let c = c0; c <= c1; c++) {
        if (solidAt(c, r) && b.y + b.h - b.vy * dt <= r * TS + 0.5) { b.y = r * TS - b.h; b.vy = 0; b.onGround = true; b.groundRow = r; break; }
      }
    } else if (b.vy < 0) {
      const r = Math.floor(b.y / TS);
      let hit = null;
      const mc = Math.floor((b.x + b.w / 2) / TS);
      if (solidAt(mc, r)) hit = mc;
      else for (let c = c0; c <= c1; c++) if (solidAt(c, r)) { hit = c; break; }
      if (hit !== null) { b.y = (r + 1) * TS; b.vy = 0; b.headHit = { c: wrapCol(hit), r: r }; }
    } else {
      const r = Math.floor((b.y + b.h + 0.5) / TS);
      if (Math.abs(b.y + b.h - r * TS) < 0.6) for (let c = c0; c <= c1; c++) if (solidAt(c, r)) { b.onGround = true; b.groundRow = r; break; }
    }
    b.justLanded = b.onGround && !wasGround;
  }
  BB.moveBody = moveBody;

  function onIce(b) { if (!b.onGround) return false; return tileAt(Math.floor((b.x + b.w / 2) / TS), b.groundRow) === '~'; }

  // ---------------- particles / popups ----------------
  function burst(x, y, color, n, spd) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = (spd || 80) * (0.4 + Math.random());
      G.parts.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, t: 0.4 + Math.random() * 0.4, c: color });
    }
  }
  function popup(x, y, text, color) { G.popups.push({ x: x, y: y, text: text, c: color || '#fff', t: 1.1 }); }
  function play(n) { if (BB.Audio && !G.silent) BB.Audio.play(n); }

  // ---------------- fighters ----------------
  function makeFighter(slot, spawn) {
    const pl = G.players[slot];
    return {
      id: slot, char: CHARS[slot].id, name: CHARS[slot].name, cpu: pl.type === 'cpu', level: pl.level || 'normal',
      x: spawn[0] - 6, y: spawn[1] - 15, w: 12, h: 15, vx: 0, vy: 0, onGround: true, groundRow: Math.round(spawn[1] / TS),
      face: spawn[0] < W / 2 ? 1 : -1, state: 'ok', stun: 0, invuln: 1.0, stompImmune: 0, koT: 0, cloudT: 0,
      stars: 0, coins: 0, sparks: 0, coyote: 0, buffer: 0, jumpHeld: false, prevBottom: 0, anim: 0, squash: 0,
      input: { mx: 0, jumpDown: false, jumpPressed: false, runDown: false, actPressed: false }, ai: null,
      stats: { stomps: 0, stolen: 0, bumps: 0, kicks: 0, hurts: 0, stars: 0 }
    };
  }

  function dropStar(f, n) {
    n = Math.min(n || 1, f.stars);
    for (let i = 0; i < n; i++) {
      f.stars--;
      G.items.push({ kind: 'star', loose: true, x: f.x + f.w / 2 - 6, y: f.y - 4, w: 12, h: 12, vx: (Math.random() < 0.5 ? -1 : 1) * (70 + Math.random() * 60), vy: -260,
        t: 0, life: 8, noPick: { owner: f.id, t: 0.9 }, onGround: false });
    }
    if (n > 0) play('starDrop');
    return n;
  }

  function hurt(f, why) {
    if (f.state !== 'ok' || f.invuln > 0) return;
    f.stats.hurts++;
    const lost = dropStar(f, 1);
    f.state = 'ko'; f.koT = T.koTime; f.vy = -260; f.vx = 0; f.stun = 0;
    burst(f.x + f.w / 2, f.y + 8, pcolor(f.id), 14, 110);
    play('hurt');
    G.shake = Math.max(G.shake, 0.15);
    if (G.stats) G.stats.hurts[why] = (G.stats.hurts[why] || 0) + 1;
    return lost;
  }

  function respawn(f) {
    f.state = 'cloud'; f.cloudT = T.cloudTime; f.invuln = T.hurtInvuln + T.cloudTime * 0.5;
    f.x = W / 2 - 6 + (f.id - 1.5) * 14; f.y = 50 - f.h; f.vx = 0; f.vy = 0; f.stun = 0; f.onGround = true;
  }

  function stun(f, t, pop) {
    if (f.state !== 'ok' || f.invuln > 0) return false;
    f.stun = Math.max(f.stun, t);
    if (pop) { f.vy = -pop; f.onGround = false; }
    return true;
  }

  function addStar(f, n, x, y) {
    f.stars += n; f.stats.stars += n;
    play('star');
    popup(x, y, '+' + n + ' STAR', '#ffe14a');
    burst(x, y, '#ffe14a', 10, 90);
  }

  function updateFighter(f, dt) {
    f.anim += dt;
    if (f.invuln > 0) f.invuln -= dt;
    if (f.stompImmune > 0) f.stompImmune -= dt;
    if (f.squash > 0) f.squash -= dt;
    const inp = f.input;
    if (f.state === 'ko') {
      f.koT -= dt; f.vy += T.gravity * 0.6 * dt; f.y += f.vy * dt;
      if (f.koT <= 0) respawn(f);
      return;
    }
    if (f.state === 'cloud') {
      f.cloudT -= dt;
      if (inp.jumpPressed || Math.abs(inp.mx) > 0.5 || f.cloudT <= 0) {
        f.state = 'ok'; f.onGround = false;
        if (inp.jumpPressed) { f.vy = -T.jumpVel * 0.6; f.jumpHeld = true; }
      } else return;
    }
    const ice = onIce(f);
    if (f.stun > 0) {
      f.stun -= dt;
      const fr = (ice ? T.iceFriction : T.friction) * dt;
      f.vx = Math.abs(f.vx) <= fr ? 0 : f.vx - Math.sign(f.vx) * fr;
      f.jumpHeld = false;
    } else {
      const target = inp.mx * (inp.runDown ? T.runSpeed : T.walkSpeed);
      let acc = f.onGround ? (ice ? T.iceAccel : T.groundAccel) : T.airAccel;
      if (inp.mx === 0 && f.onGround) acc = ice ? T.iceFriction : T.friction;
      const d = target - f.vx;
      f.vx += Math.max(-acc * dt, Math.min(acc * dt, d));
      if (inp.mx > 0.2) f.face = 1; else if (inp.mx < -0.2) f.face = -1;
      // jump with coyote time and buffer
      f.coyote = f.onGround ? T.coyoteTime : f.coyote - dt;
      f.buffer = inp.jumpPressed ? T.jumpBuffer : f.buffer - dt;
      if (f.buffer > 0 && f.coyote > 0) {
        f.vy = -T.jumpVel; f.coyote = 0; f.buffer = 0; f.jumpHeld = true; f.onGround = false;
        play('jump');
      }
      if (f.jumpHeld && !inp.jumpDown && f.vy < 0) { f.vy *= T.jumpCut; f.jumpHeld = false; }
      if (f.vy >= 0) f.jumpHeld = false;
      if (inp.actPressed && f.sparks > 0) throwSpark(f);
    }
    f.vy = Math.min(T.maxFall, f.vy + T.gravity * dt);
    f.prevBottom = f.y + f.h;
    const fallSpeed = f.vy;
    moveBody(f, dt);
    if (f.headHit) bumpTile(f.headHit.c, f.headHit.r, f);
    if (f.justLanded) {
      if (tileAt(Math.floor((f.x + f.w / 2) / TS), f.groundRow) === 'S') {
        f.vy = -T.springVel; f.onGround = false; f.squash = 0.15; play('jump'); G.springT = 0.2; G.springCol = Math.floor((f.x + f.w / 2) / TS);
      } else if (fallSpeed > 200) { f.squash = 0.1; play('land'); }
    }
    if (f.y > H) {   // fell into lava or off the bottom
      burst(f.x + f.w / 2, H - 6, '#ff7a2a', 16, 120);
      f.invuln = 0; hurt(f, 'lava');
    }
    if (G.arenaId === 'lava' && f.y + f.h > 17 * TS + 2 && tileAt(Math.floor((f.x + f.w / 2) / TS), 17) === 'L' && f.state === 'ok') {
      f.invuln = 0; hurt(f, 'lava');
    }
  }

  // ---------------- bump & quake ----------------
  function standingOn(b, c, r) {
    if (!b.onGround || b.groundRow !== r) return false;
    return spanOverlap(b.x, b.x + b.w, (c - 1) * TS, (c + 2) * TS);
  }

  function bumpTile(c, r, by) {
    const ch = tileAt(c, r);
    if (!bumpable(ch)) { play('bonk'); return; }
    if (ch === 'Q') { quake(by, c, r); return; }
    for (let k = -1; k <= 1; k++) G.bumpT[r][wrapCol(c + k)] = 0.18;
    play('bump');
    by.stats.bumps++;
    // critters on top
    for (const cr of G.critters) {
      if (cr.state === 'walk' || cr.state === 'flipped') {
        if (!standingOn(cr, c, r)) continue;
        bumpCritter(cr, by);
      }
    }
    for (const f of G.f) if (f !== by && f.state === 'ok' && standingOn(f, c, r)) {
      if (stun(f, T.bumpStun, 220)) { burst(f.x + 6, f.y + 15, '#fff', 6, 60); popup(f.x + 6, f.y - 6, 'BONK!', pcolor(by.id)); if (G.stats) G.stats.bumpStuns++; }
    }
    for (const it of G.items) {
      if (it.kind === 'coin' && standingOn(it, c, r)) { collectCoin(by, it); }
      else if (it.loose && it.onGround && standingOn(it, c, r)) { it.vy = -220; it.onGround = false; }
    }
    for (const e of G.embers) {
      if (spanOverlap(e.x - 6, e.x + 6, (c - 1) * TS, (c + 2) * TS) && e.y > r * TS - 28 && e.y < r * TS) { e.dead = true; burst(e.x, e.y, '#ff9a3a', 10, 80); }
    }
  }

  function bumpCritter(cr, by) {
    if (cr.state === 'flipped') { cr.state = 'walk'; cr.vy = -150; cr.onGround = false; play('bonk'); return; }
    if (cr.kind === 'thorn' && !cr.cracked) {
      cr.cracked = true; cr.vy = -140; cr.onGround = false; cr.mad = Math.min(2, cr.mad + 1); play('angry'); return;
    }
    flipCritter(cr, by);
  }
  function flipCritter(cr, by) {
    cr.state = 'flipped'; cr.flipT = T.flipTime * (1 - cr.mad * 0.18); cr.vy = -170; cr.onGround = false; cr.vx = 0; cr.cracked = false;
    cr.flippedBy = by ? by.id : -1;
    play('flip');
  }

  function quake(by, c, r) {
    if (G.quakeUses <= 0) return;
    G.quakeUses--;
    G.qT = 0.35;
    G.shake = 0.5 * T.screenShake;
    play('quake');
    by.stats.bumps++;
    if (G.stats) G.stats.quakes++;
    for (const cr of G.critters) {
      if (!cr.onGround) continue;
      if (cr.state === 'walk') flipCritter(cr, by);
      else if (cr.state === 'flipped') { cr.state = 'walk'; cr.vy = -150; cr.onGround = false; }
    }
    for (const f of G.f) if (f !== by && f.state === 'ok' && f.onGround) stun(f, T.quakeStun, 200);
    for (const e of G.embers) { e.dead = true; burst(e.x, e.y, '#ff9a3a', 8, 80); }
    for (const it of G.items) if (it.kind === 'coin') collectCoin(by, it);
    if (G.quakeUses <= 0) {
      for (let cc = 0; cc < COLS; cc++) for (let rr = 0; rr < ROWS; rr++) if (G.grid[rr][cc] === 'Q') setTile(cc, rr, '.');
    }
  }
  function setTile(c, r, ch) { const row = G.grid[r]; G.grid[r] = row.substring(0, c) + ch + row.substring(c + 1); }

  // ---------------- critters ----------------
  const PIPES = { top: [{ x: 22, y: 80, dir: 1 }, { x: W - 22 - 14, y: 80, dir: -1 }] };
  function critterMax() {
    const base = { few: [2, 4], normal: [T.critterMaxStart, T.critterMaxEnd], lots: [5, 9] }[G.settings.critters] || [3, 6];
    const k = Math.min(1, G.fightT / T.critterRampTime);
    return Math.round(base[0] + (base[1] - base[0]) * k);
  }
  function spawnCritter(side) {
    const p = PIPES.top[side];
    let kind = 'beetle';
    const rr = Math.random();
    if (G.fightT >= T.thornStart && rr < T.thornChance) kind = 'thorn';
    else if (G.fightT >= T.hopperStart && rr < T.thornChance + T.hopperChance) kind = 'hopper';
    G.critters.push({ kind: kind, x: p.x, y: p.y - 12, w: 14, h: 12, vx: 0, vy: 0, dir: p.dir, state: 'walk', flipT: 0, mad: 0, cracked: false,
      onGround: false, hopT: 0.5, anim: Math.random() * 3, emerge: 0.5 });
    G.pipeFx = G.pipeFx || [0, 0]; G.pipeFx[side] = 0.4;
    play('spawn');
  }
  function critterSpeed(cr) {
    let s = T.critterSpeed * (1 + cr.mad * T.critterMadBoost);
    if (cr.kind === 'hopper') s *= 1.15;
    if (cr.kind === 'thorn') s *= 0.9;
    if (cr.cracked) s *= 1.5;
    return s;
  }
  function updateCritter(cr, dt) {
    cr.anim += dt;
    if (cr.state === 'dead') {
      cr.vy += T.gravity * 0.7 * dt; cr.x = wrapX(cr.x + cr.vx * dt); cr.y += cr.vy * dt;
      if (cr.y > H + 20) cr.remove = true;
      return;
    }
    if (cr.state === 'pipe') {
      cr.pipeT -= dt;
      if (cr.pipeT <= 0) {
        const p = PIPES.top[cr.side];
        cr.state = 'walk'; cr.x = p.x; cr.y = p.y - cr.h; cr.dir = p.dir; cr.vy = 0; cr.emerge = 0.5;
        G.pipeFx = G.pipeFx || [0, 0]; G.pipeFx[cr.side] = 0.4;
      }
      return;
    }
    if (cr.emerge > 0) { cr.emerge -= dt; cr.vx = cr.dir * critterSpeed(cr) * 0.6; cr.x = wrapX(cr.x + cr.vx * dt); return; }
    if (cr.state === 'flipped') {
      cr.flipT -= dt;
      const fr = 400 * dt; cr.vx = Math.abs(cr.vx) <= fr ? 0 : cr.vx - Math.sign(cr.vx) * fr;
      if (cr.flipT <= 0) {
        cr.state = 'walk'; cr.mad = Math.min(2, cr.mad + 1); cr.vy = -160; cr.onGround = false; play('angry');
        burst(cr.x + 7, cr.y + 6, '#ff5a5a', 6, 50);
      }
    } else {
      cr.vx = cr.dir * critterSpeed(cr);
      if (cr.kind === 'hopper' && cr.onGround) {
        cr.hopT -= dt;
        if (cr.hopT <= 0) { cr.vy = -230 - cr.mad * 20; cr.onGround = false; cr.hopT = 0.35 + Math.random() * 0.3; }
      }
    }
    cr.vy = Math.min(T.maxFall, cr.vy + T.gravity * (cr.kind === 'hopper' ? 0.75 : 1) * dt);
    moveBody(cr, dt);
    if (cr.hitWall && cr.state === 'walk') cr.dir = -cr.dir;
    // bottom pipes: critters on the floor walking into the screen edge go back up
    if (cr.state === 'walk' && cr.onGround && cr.groundRow === 17) {
      if ((cr.dir < 0 && cr.x < 6) || (cr.dir > 0 && cr.x + cr.w > W - 6)) {
        cr.state = 'pipe'; cr.side = cr.dir < 0 ? 0 : 1; cr.pipeT = 1.0; play('pipe');
      }
    }
    if (cr.y > H) { cr.remove = true; if (G.arenaId === 'lava') burst(cr.x + 7, H - 6, '#ff7a2a', 8, 80); }
  }
  function kickCritter(cr, f) {
    cr.state = 'dead'; cr.vx = (dxWrap(f.x + f.w / 2, cr.x + cr.w / 2) >= 0 ? 1 : -1) * 170; cr.vy = -230;
    play('kick');
    f.stats.kicks++;
    giveCoin(f, cr.x + 7, cr.y);
    burst(cr.x + 7, cr.y + 6, '#fff', 8, 90);
  }
  function giveCoin(f, x, y) {
    f.coins++;
    play('coin');
    if (f.coins >= T.coinsPerStar) { f.coins -= T.coinsPerStar; addStar(f, 1, x, y - 10); }
    else popup(x, y, '+1', '#ffd23a');
  }

  // ---------------- items: stars, coins, spark jars ----------------
  function surfaceSpots() {
    if (G.spots) return G.spots;
    const s = [];
    for (let r = 1; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const ch = G.grid[r][c];
      if ((ch === '=' || ch === '~' || ch === '#') && !solid(tileAt(c, r - 1)) && !solid(tileAt(c, r - 2))) s.push([c, r]);
    }
    G.spots = s; return s;
  }
  function spawnFloater(kind) {
    const spots = surfaceSpots();
    for (let tries = 0; tries < 30; tries++) {
      const sp = spots[Math.floor(Math.random() * spots.length)];
      const x = sp[0] * TS + 2, y = sp[1] * TS - 26;
      if (sp[0] < 3 || sp[0] > COLS - 4) { if (sp[1] === 5) continue; }
      let near = false;
      for (const f of G.f) if (Math.abs(dxWrap(f.x, x)) < 60 && Math.abs(f.y - y) < 40) near = true;
      for (const it of G.items) if (!it.loose && Math.abs(dxWrap(it.x, x)) < 64 && Math.abs(it.y - y) < 40) near = true;
      if (near && tries < 25) continue;
      G.items.push({ kind: kind, loose: false, x: x, y: y, w: 12, h: 12, vx: 0, vy: 0, t: 0, appear: 0.6, life: kind === 'jar' ? 14 : 999 });
      if (kind === 'star') play('spawn');
      return;
    }
  }
  function spawnCoin() {
    const side = Math.random() < 0.5 ? 0 : 1, p = PIPES.top[side];
    G.items.push({ kind: 'coin', loose: false, slide: true, x: p.x, y: p.y - 10, w: 10, h: 10, vx: p.dir * 60, vy: 0, t: 0, life: 30, dir: p.dir });
  }
  function collectCoin(f, it) { it.remove = true; giveCoin(f, it.x + 5, it.y); }

  function updateItem(it, dt) {
    it.t += dt;
    if (it.appear > 0) it.appear -= dt;
    if (it.noPick) { it.noPick.t -= dt; if (it.noPick.t <= -0.6) it.noPick = null; }
    if (it.life !== undefined) { it.life -= dt; if (it.life <= 0) { it.remove = true; if (it.kind === 'star') G.timers.star = Math.min(G.timers.star, 0.5); return; } }
    if (it.kind === 'coin') {
      it.vx = it.dir * 60;
      it.vy = Math.min(T.maxFall, it.vy + T.gravity * dt);
      moveBody(it, dt);
      if (it.hitWall) it.dir = -it.dir;
      if (it.onGround && it.groundRow === 17 && ((it.dir < 0 && it.x < 6) || (it.dir > 0 && it.x + it.w > W - 6))) it.remove = true;
      if (it.y > H) it.remove = true;
    } else if (it.loose) {
      it.vy = Math.min(T.maxFall, it.vy + T.gravity * 0.8 * dt);
      const vy0 = it.vy;
      moveBody(it, dt);
      if (it.onGround) { it.vx *= Math.pow(0.02, dt); if (vy0 > 120) { it.vy = -vy0 * 0.45; it.onGround = false; } }
      if (it.hitWall) it.vx = -it.vx * 0.5;
      if (it.y > H) { it.remove = true; G.timers.star = Math.min(G.timers.star, 0.3); }
    }
    // pickup
    if (it.appear > 0.3) return;
    for (const f of G.f) {
      if (f.state !== 'ok' || !overlap(f, it)) continue;
      if (it.noPick && ((it.noPick.owner === f.id && it.noPick.t > -0.6) || it.noPick.t > 0)) continue;
      if (it.kind === 'star') { it.remove = true; addStar(f, 1, it.x + 6, it.y); if (!it.loose) G.timers.star = G.rush ? T.starRushDelay : T.starSpawnDelay; if (it.loose && it.noPick && G.stats) G.stats.steals++; }
      else if (it.kind === 'coin') collectCoin(f, it);
      else if (it.kind === 'jar') { it.remove = true; f.sparks = T.sparkThrows; play('powerup'); popup(it.x + 6, it.y, 'SPARKS x' + T.sparkThrows, '#9ff'); }
      break;
    }
  }

  // ---------------- sparks (thrown) ----------------
  function throwSpark(f) {
    f.sparks--;
    G.sparks.push({ x: f.x + f.w / 2 + f.face * 6 - 4, y: f.y + 3, w: 8, h: 8, vx: f.face * T.sparkSpeed, vy: 40, owner: f.id, life: 1.8, onGround: false });
    play('spark');
  }
  function updateSpark(s, dt) {
    s.life -= dt;
    s.vy = Math.min(T.maxFall, s.vy + 900 * dt);
    const vx0 = s.vx;
    moveBody(s, dt);
    if (s.onGround) { s.vy = -170; s.onGround = false; }
    if (s.hitWall) { s.dead = true; burst(s.x + 4, s.y + 4, '#9ff', 6, 60); return; }
    s.vx = vx0;
    if (s.life <= 0 || s.y > H) { s.dead = true; return; }
    for (const f of G.f) {
      if (f.id === s.owner || f.state !== 'ok' || f.invuln > 0 || !overlap(f, s)) continue;
      s.dead = true;
      const by = G.f[s.owner];
      stun(f, 1.2, 160); const n = dropStar(f, 1);
      if (n && by) by.stats.stolen++;
      burst(s.x + 4, s.y + 4, '#9ff', 10, 90); popup(f.x + 6, f.y - 6, 'ZAP!', '#9ff');
      return;
    }
    for (const cr of G.critters) {
      if ((cr.state !== 'walk' && cr.state !== 'flipped') || cr.emerge > 0 || !overlap(cr, s)) continue;
      s.dead = true; const by = G.f[s.owner];
      if (by) kickCritter(cr, by);
      return;
    }
    for (const e of G.embers) if (!e.dead && Math.abs(dxWrap(s.x + 4, e.x)) < 10 && Math.abs(s.y + 4 - e.y) < 10) { e.dead = true; s.dead = true; burst(e.x, e.y, '#ff9a3a', 8, 80); }
  }

  // ---------------- embers (bouncing fire hazard) ----------------
  function spawnEmber() {
    const dir = Math.random() < 0.5 ? 1 : -1;
    const lanes = [60, 124, 188, 248];
    const y = lanes[Math.floor(Math.random() * lanes.length)];
    G.embers.push({ x: dir > 0 ? 0 : W - 1, y: y, y0: y, dir: dir, t: 0, life: 15 });
    play('ember');
  }
  function updateEmber(e, dt) {
    e.t += dt; e.life -= dt;
    e.x = wrapX(e.x + e.dir * T.emberSpeed * (1 + G.fightT / 300) * dt);
    e.y = e.y0 + Math.sin(e.t * 3) * 10;
    if (e.life <= 0) e.dead = true;
    for (const f of G.f) if (f.state === 'ok' && Math.abs(dxWrap(f.x + f.w / 2, e.x)) < 10 && Math.abs(f.y + 7 - e.y) < 12) hurt(f, 'ember');
  }

  // ---------------- interactions ----------------
  function fighterVsFighter() {
    const fs = G.f;
    for (let i = 0; i < fs.length; i++) for (let j = i + 1; j < fs.length; j++) {
      const a = fs[i], b = fs[j];
      if (a.state !== 'ok' || b.state !== 'ok' || !overlap(a, b)) continue;
      // stomp?
      let top = null, bot = null;
      if (a.vy > 0 && a.prevBottom <= b.y + 6 && a.y < b.y) { top = a; bot = b; }
      else if (b.vy > 0 && b.prevBottom <= a.y + 6 && b.y < a.y) { top = b; bot = a; }
      if (top) {
        top.vy = -(top.input.jumpDown ? T.jumpVel * 0.95 : T.jumpVel * 0.6); top.jumpHeld = top.input.jumpDown; top.y = bot.y - top.h; top.onGround = false;
        if (bot.stompImmune <= 0 && bot.invuln <= 0) {
          bot.stun = Math.max(bot.stun, T.stompStun); bot.stompImmune = T.stompImmune; bot.squash = 0.35;
          const n = dropStar(bot, 1);
          top.stats.stomps++; if (n) top.stats.stolen++;
          if (G.stats) G.stats.stomps++;
          play('stomp'); burst(bot.x + 6, bot.y, '#fff', 10, 90); popup(bot.x + 6, bot.y - 8, n ? 'STOMP!' : 'BOP', pcolor(top.id));
        } else play('bonk');
        continue;
      }
      // side push
      const d = dxWrap(a.x + a.w / 2, b.x + b.w / 2);
      const push = (a.w - Math.abs(d)) / 2 + 0.5;
      const s = d >= 0 ? 1 : -1;
      a.x = wrapX(a.x - s * push); b.x = wrapX(b.x + s * push);
      const rel = (a.vx - b.vx) * s;
      if (rel > 40) {
        const av = a.vx, bv = b.vx;
        a.vx = bv * 0.9 - s * 40; b.vx = av * 0.9 + s * 40;
        play('bonk');
      }
    }
  }

  function fighterVsCritters() {
    for (const f of G.f) {
      if (f.state !== 'ok') continue;
      for (const cr of G.critters) {
        if ((cr.state !== 'walk' && cr.state !== 'flipped') || cr.emerge > 0 || !overlap(f, cr)) continue;
        if (cr.state === 'flipped') { kickCritter(cr, f); continue; }
        if (f.vy > 0 && f.prevBottom <= cr.y + 5 && cr.kind !== 'thorn') {
          flipCritter(cr, f); f.vy = -(f.input.jumpDown ? T.jumpVel * 0.85 : T.jumpVel * 0.55); f.y = cr.y - f.h;
          burst(cr.x + 7, cr.y, '#fff', 6, 60);
          continue;
        }
        if (f.invuln <= 0) hurt(f, cr.kind);
      }
    }
    // critters turn around when they meet
    const cs = G.critters;
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
      const a = cs[i], b = cs[j];
      if (a.state !== 'walk' || b.state !== 'walk' || a.emerge > 0 || b.emerge > 0 || !overlap(a, b)) continue;
      const d = dxWrap(a.x, b.x);
      if (d >= 0 && a.dir > 0) a.dir = -1; else if (d < 0 && a.dir < 0) a.dir = 1;
      if (d >= 0 && b.dir < 0) b.dir = 1; else if (d < 0 && b.dir > 0) b.dir = -1;
    }
  }

  // ---------------- rounds ----------------
  function chooseArena() {
    const a = G.settings.arena;
    if (a !== 'random') return a;
    let pick;
    do { pick = ARENA_IDS[Math.floor(Math.random() * ARENA_IDS.length)]; } while (pick === G.arenaId && G.round > 0);
    return pick;
  }

  function startRound() {
    G.round++;
    G.arenaId = window.__forceArena || chooseArena();
    G.arena = ARENAS[G.arenaId];
    G.grid = G.arena.map.slice();
    G.bumpT = []; for (let r = 0; r < ROWS; r++) G.bumpT.push(new Array(COLS).fill(0));
    G.spots = null;
    G.quakeUses = T.quakeUses;
    G.critters = []; G.items = []; G.sparks = []; G.embers = []; G.parts = []; G.popups = [];
    G.f = [];
    const order = [0, 1, 2, 3].filter(function (i) { return G.players[i]; });
    order.forEach(function (slot, k) { G.f.push(makeFighter(slot, G.arena.spawns[k])); });
    // index fighters by slot id for owner lookups
    const byId = []; for (const f of G.f) byId[f.id] = f;
    G.byId = byId;
    G.phase = 'countdown'; G.phaseT = T.countdownSeconds + 0.6; G.lastTick = Math.ceil(G.phaseT);
    G.fightT = 0; G.rush = false; G.roundWinner = -1;
    G.timers = { critter: 1.0, star: 1.5, coin: T.coinInterval, jar: T.sparkInterval * 0.6, ember: T.emberStart, side: 0 };
    G.starsToWin = G.settings.stars;
    G.pipeFx = [0, 0];
    if (BB.AI) BB.AI.prepare(G);
    if (BB.Audio) { BB.Audio.setMusicOn(G.settings.music); BB.Audio.startMusic(false); BB.Audio.setTempo(false); }
  }

  function startMatch() {
    G.scene = 'playing'; G.paused = false; G.round = 0; G.scores = [0, 0, 0, 0]; G.matchWinner = -1;
    G.endless = scoringEndless();
    G.stats = { stomps: 0, steals: 0, bumpStuns: 0, quakes: 0, hurts: {} };
    startRound();
  }

  function startFromTitle() {
    const s = G.settings;
    let humans = 0; for (let i = 0; i < 4; i++) if (G.players[i] && G.players[i].type !== 'cpu') humans++;
    if (humans === 0) return false;
    // compact humans to the front, then CPUs
    const hs = G.players.filter(function (p) { return p && p.type !== 'cpu'; });
    let cpus = Math.min(s.cpus, 4 - hs.length);
    if (hs.length === 1 && cpus === 0) cpus = 1;
    G.players = [null, null, null, null];
    hs.forEach(function (p, i) { G.players[i] = p; });
    const lv = ['easy', 'normal', 'hard'];
    for (let k = 0; k < cpus; k++) {
      const level = s.level === 'mixed' ? lv[k % 3] : s.level;
      G.players[hs.length + k] = { type: 'cpu', pad: -1, level: level };
    }
    startMatch();
    return true;
  }

  function endRound(w) {
    G.phase = 'result'; G.phaseT = T.roundResultTime; G.roundWinner = w.id;
    G.scores[w.id]++;
    play('roundWin');
    if (BB.Audio) BB.Audio.stopMusic();
    if (!scoringEndless() && G.scores[w.id] >= T.pointsToWin) G.matchWinner = w.id;
  }

  function update(dt) {
    G.time += dt;
    if (G.scene !== 'playing' || G.paused) return;
    if (G.shake > 0) G.shake -= dt;
    if (G.qT > 0) G.qT -= dt;
    if (G.springT > 0) G.springT -= dt;
    for (let r = 0; r < ROWS; r++) { const row = G.bumpT[r]; for (let c = 0; c < COLS; c++) if (row[c] > 0) row[c] -= dt; }
    if (G.pipeFx) for (let i = 0; i < 2; i++) if (G.pipeFx[i] > 0) G.pipeFx[i] -= dt;
    for (const p of G.parts) { p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; }
    G.parts = G.parts.filter(function (p) { return p.t > 0; });
    for (const p of G.popups) { p.t -= dt; p.y -= 18 * dt; }
    G.popups = G.popups.filter(function (p) { return p.t > 0; });

    if (G.phase === 'countdown') {
      G.phaseT -= dt;
      const n = Math.ceil(G.phaseT - 0.6);
      if (n !== G.lastTick) { G.lastTick = n; if (n > 0) play('tick'); else if (n === 0) play('go'); }
      if (G.phaseT <= 0.6) G.phase = 'fight';
      // let players wiggle in place during countdown? keep still.
      return;
    }
    if (G.phase === 'result') {
      G.phaseT -= dt;
      for (const f of G.f) { f.input = { mx: 0, jumpDown: false, jumpPressed: false, runDown: false, actPressed: false }; updateFighter(f, dt); }
      if (G.phaseT <= 0) {
        if (G.matchWinner >= 0) { G.scene = 'over'; G.overT = 0; play('matchWin'); }
        else startRound();
      }
      return;
    }
    // fight
    G.fightT += dt;
    if (!G.rush && G.fightT >= T.starRushTime) { G.rush = true; popup(W / 2, 120, 'STAR RUSH!', '#ffe14a'); G.timers.star = Math.min(G.timers.star, 0.5); if (BB.Audio) BB.Audio.setTempo(true); }
    // spawners
    const tm = G.timers;
    tm.critter -= dt;
    const alive = G.critters.filter(function (c) { return c.state !== 'dead'; }).length;
    if (tm.critter <= 0) {
      if (alive < critterMax()) { spawnCritter(tm.side); tm.side = 1 - tm.side; }
      tm.critter = T.critterSpawnDelay * (G.settings.critters === 'lots' ? 0.65 : G.settings.critters === 'few' ? 1.4 : 1);
    }
    const floating = G.items.filter(function (i) { return i.kind === 'star' && !i.loose; }).length;
    const looseStars = G.items.filter(function (i) { return i.kind === 'star' && i.loose; }).length;
    const wantFloating = G.rush ? 3 : (G.f.length >= 3 ? 2 : 1);
    if (floating < wantFloating) {
      tm.star -= dt;
      if (tm.star <= 0 && looseStars < 3) { spawnFloater('star'); tm.star = G.rush ? T.starRushDelay : T.starSpawnDelay; }
    }
    tm.coin -= dt; if (tm.coin <= 0) { spawnCoin(); tm.coin = T.coinInterval * (0.7 + Math.random() * 0.6); }
    tm.jar -= dt; if (tm.jar <= 0) { if (!G.items.some(function (i) { return i.kind === 'jar'; })) spawnFloater('jar'); tm.jar = T.sparkInterval * (0.7 + Math.random() * 0.6); }
    tm.ember -= dt; if (tm.ember <= 0) { if (G.embers.length < 2) spawnEmber(); tm.ember = T.emberInterval * (0.7 + Math.random() * 0.6); }

    // inputs
    for (const f of G.f) {
      if (f.cpu || window.CPU_HUMANS) f.input = BB.AI ? BB.AI.think(f, G, dt) : f.input;
      else f.input = readInput(G.players[f.id]);
    }
    for (const f of G.f) updateFighter(f, dt);
    for (const cr of G.critters) updateCritter(cr, dt);
    G.critters = G.critters.filter(function (c) { return !c.remove; });
    fighterVsFighter();
    fighterVsCritters();
    for (const it of G.items) updateItem(it, dt);
    G.items = G.items.filter(function (i) { return !i.remove; });
    for (const s of G.sparks) updateSpark(s, dt);
    G.sparks = G.sparks.filter(function (s) { return !s.dead; });
    for (const e of G.embers) updateEmber(e, dt);
    G.embers = G.embers.filter(function (e) { return !e.dead; });
    // round win
    let best = null;
    for (const f of G.f) if (f.stars >= G.starsToWin && (!best || f.stars > best.stars)) best = f;
    if (best) endRound(best);
  }

  // ---------------- input ----------------
  const NOIN = { mx: 0, jumpDown: false, jumpPressed: false, runDown: false, actPressed: false };
  let edgeOK = true;   // pad presses count only in the first logic step of a drawn frame
  function readInput(pl) {
    const I = BB.Input;
    if (!pl) return NOIN;
    if (pl.type === 'pad') {
      const p = I.pad(pl.pad);
      if (!p) return NOIN;
      let mx = Math.abs(p.axes[0]) > 0.3 ? Math.sign(p.axes[0]) * Math.min(1, (Math.abs(p.axes[0]) - 0.3) / 0.5) : 0;
      if (p.down[14]) mx = -1; if (p.down[15]) mx = 1;
      return { mx: mx, jumpDown: p.down[0], jumpPressed: edgeOK && p.just[0], runDown: p.down[1] || p.down[2] || p.down[5] || p.down[7],
        actPressed: edgeOK && (p.just[1] || p.just[2] || p.just[5] || p.just[7] || p.just[3]) };
    }
    if (pl.kbd === 1) {
      let mx = 0; if (I.keyDown('KeyA')) mx -= 1; if (I.keyDown('KeyD')) mx += 1;
      return { mx: mx, jumpDown: I.keyDown('KeyW') || I.keyDown('Space'), jumpPressed: I.keyPressed('KeyW') || I.keyPressed('Space'),
        runDown: I.keyDown('ShiftLeft') || I.keyDown('KeyF'), actPressed: I.keyPressed('ShiftLeft') || I.keyPressed('KeyF') };
    }
    let mx = 0; if (I.keyDown('ArrowLeft')) mx -= 1; if (I.keyDown('ArrowRight')) mx += 1;
    return { mx: mx, jumpDown: I.keyDown('ArrowUp'), jumpPressed: I.keyPressed('ArrowUp'),
      runDown: I.keyDown('ShiftRight') || I.keyDown('Enter') || I.keyDown('NumpadEnter'), actPressed: I.keyPressed('ShiftRight') || I.keyPressed('Enter') || I.keyPressed('NumpadEnter') };
  }

  // menu helpers: returns list of {dir} navigation from all pads + keyboard
  function menuNav() {
    const I = BB.Input, out = { up: false, down: false, left: false, right: false };
    for (const p of I.pads()) {
      if (p.just[12]) out.up = true; if (p.just[13]) out.down = true; if (p.just[14]) out.left = true; if (p.just[15]) out.right = true;
      const ax = p.axes[0], ay = p.axes[1];
      const st = G.stickState[p.index] || (G.stickState[p.index] = { x: 0, y: 0 });
      const nx = ax > 0.6 ? 1 : ax < -0.6 ? -1 : 0, ny = ay > 0.6 ? 1 : ay < -0.6 ? -1 : 0;
      if (nx !== st.x && nx) { if (nx > 0) out.right = true; else out.left = true; }
      if (ny !== st.y && ny) { if (ny > 0) out.down = true; else out.up = true; }
      st.x = nx; st.y = ny;
    }
    if (I.keyPressed('ArrowUp') || I.keyPressed('KeyW')) out.up = true;
    if (I.keyPressed('ArrowDown') || I.keyPressed('KeyS')) out.down = true;
    if (I.keyPressed('ArrowLeft') || I.keyPressed('KeyA')) out.left = true;
    if (I.keyPressed('ArrowRight') || I.keyPressed('KeyD')) out.right = true;
    return out;
  }
  G.stickState = {};

  const MENU = [
    { id: 'cpus', label: 'CPU PLAYERS', vals: [0, 1, 2, 3] },
    { id: 'level', label: 'CPU LEVEL', vals: CPU_LEVELS },
    { id: 'arena', label: 'ARENA', vals: ['random'].concat(ARENA_IDS) },
    { id: 'stars', label: 'STARS TO WIN', vals: STAR_OPTS },
    { id: 'critters', label: 'CRITTERS', vals: CRITTER_LEVELS },
    { id: 'music', label: 'MUSIC', vals: [true, false] }
  ];
  BB.MENU = MENU;

  function joinedIndexOf(test) { for (let i = 0; i < 4; i++) if (G.players[i] && test(G.players[i])) return i; return -1; }
  function freeSlot() { for (let i = 0; i < 4; i++) if (!G.players[i] || G.players[i].type === 'cpu') return i; return -1; }

  function titleInput() {
    const I = BB.Input;
    for (const p of I.pads()) {
      const j = joinedIndexOf(function (pl) { return pl.type === 'pad' && pl.pad === p.index; });
      if (p.just[0] && j < 0) { const s = freeSlot(); if (s >= 0) { G.players[s] = { type: 'pad', pad: p.index }; play('join'); } }
      else if (p.just[1] && j >= 0) { G.players[j] = null; play('menu'); }
      if (p.just[9] && j >= 0) { if (startFromTitle()) return; }
    }
    if (I.keyPressed('Space') && joinedIndexOf(function (pl) { return pl.kbd === 1; }) < 0) { const s = freeSlot(); if (s >= 0) { G.players[s] = { type: 'kbd', kbd: 1, pad: -1 }; play('join'); } }
    if ((I.keyPressed('Enter') || I.keyPressed('NumpadEnter')) && joinedIndexOf(function (pl) { return pl.kbd === 2; }) < 0) { const s = freeSlot(); if (s >= 0) { G.players[s] = { type: 'kbd', kbd: 2, pad: -1 }; play('join'); } }
    if (I.keyPressed('Escape')) { if (startFromTitle()) return; }
    const n = menuNav();
    if (n.up) { G.menuRow = (G.menuRow + MENU.length - 1) % MENU.length; play('menu'); }
    if (n.down) { G.menuRow = (G.menuRow + 1) % MENU.length; play('menu'); }
    if (n.left || n.right) {
      const m = MENU[G.menuRow], cur = m.vals.indexOf(G.settings[m.id]);
      const k = (Math.max(0, cur) + (n.right ? 1 : m.vals.length - 1)) % m.vals.length;
      G.settings[m.id] = m.vals[k];
      if (m.id === 'music' && BB.Audio) BB.Audio.setMusicOn(G.settings.music);
      play('menu');
    }
  }

  function anyJust(btns) {
    const I = BB.Input;
    for (const p of I.pads()) {
      const joined = joinedIndexOf(function (pl) { return pl.type === 'pad' && pl.pad === p.index; }) >= 0;
      if (!joined && G.players.some(function (pl) { return pl && pl.type === 'pad'; })) continue;
      for (const b of btns) if (p.just[b]) return b;
    }
    return -1;
  }

  function pause(on) {
    if (G.scene !== 'playing') return;
    G.paused = on;
    if (BB.Audio) { if (on) BB.Audio.stopMusic(); else if (G.phase !== 'result') BB.Audio.startMusic(G.rush); }
  }
  function toTitle() {
    G.scene = 'title'; G.paused = false;
    for (let i = 0; i < 4; i++) if (G.players[i] && G.players[i].type === 'cpu') G.players[i] = null;
    if (BB.Audio) BB.Audio.stopMusic();
  }

  function frameInput() {
    const I = BB.Input;
    if (G.scene === 'title') { titleInput(); return; }
    if (G.scene === 'over') {
      G.overT = (G.overT || 0) + 1 / 60;
      if (G.overT < 1) return;
      const b = anyJust([0, 9, 1]);
      if (b === 0 || b === 9 || I.keyPressed('Space') || I.keyPressed('Enter')) startMatch();
      else if (b === 1 || I.keyPressed('Escape') || I.keyPressed('KeyT')) toTitle();
      return;
    }
    // playing: late joiners (pad pressing A) take a CPU or free slot from next round
    for (const p of I.pads()) {
      if (p.just[0] && joinedIndexOf(function (pl) { return pl.type === 'pad' && pl.pad === p.index; }) < 0) {
        const s = freeSlot();
        if (s >= 0 && G.paused === false) { G.pendingJoin = G.pendingJoin || []; if (!G.pendingJoin.some(function (q) { return q.pad === p.index; })) { G.pendingJoin.push({ slot: s, pad: p.index }); popup(W / 2, 40, 'P' + (s + 1) + ' JOINS NEXT ROUND', pcolor(s)); play('join'); } }
      }
    }
    if (G.pendingJoin && G.phase === 'result' && G.phaseT < 0.05) {
      for (const q of G.pendingJoin) G.players[q.slot] = { type: 'pad', pad: q.pad };
      G.pendingJoin = null;
    }
    if (G.paused) {
      const b = anyJust([9, 0, 3, 1]);
      if (b === 9 || b === 0 || I.keyPressed('Escape')) pause(false);
      else if (b === 3 || I.keyPressed('KeyR')) startMatch();
      else if (b === 1 || I.keyPressed('KeyT')) toTitle();
      return;
    }
    if (anyJust([9]) === 9 || I.keyPressed('Escape')) pause(true);
  }

  // ---------------- main loop ----------------
  let acc = 0, lastT = 0, fpsT = 0, fpsN = 0;
  G.fps = 60;
  function frame(ts) {
    requestAnimationFrame(frame);
    const now = ts / 1000;
    let dt = lastT ? now - lastT : 1 / 60;
    lastT = now;
    fpsT += dt; fpsN++; if (fpsT >= 1) { G.fps = fpsN / fpsT; fpsT = 0; fpsN = 0; }
    if (dt > 0.1) dt = 0.1;
    acc += dt;
    BB.Input.poll();
    frameInput();
    let steps = 0;
    edgeOK = true;
    while (acc >= 1 / 60 && steps < 5) {
      update(1 / 60); acc -= 1 / 60; steps++;
      if (steps === 1) { BB.Input.endFrame(); edgeOK = false; }   // edge presses are consumed by the first step
    }
    if (steps === 0) BB.Input.endFrame();
    else edgeOK = true;
    if (BB.Render) BB.Render.draw(G);
  }

  // ---------------- hooks ----------------
  window.liveTuning = true;
  window.addEventListener('tuning-changed', function () { loadTuning(false); });
  window.addEventListener('scoring-changed', function () { G.endless = scoringEndless(); });
  window.addEventListener('storage', function (e) { if (e.key === 'tvgames.scoring' || e.key === null) G.endless = scoringEndless(); });
  window.gameHooks = {
    pause: function () { pause(true); },
    resume: function () { pause(false); },
    restart: function () { if (G.scene === 'title') startFromTitle(); else startMatch(); },
    state: function () {
      const scene = G.scene === 'playing' ? (G.paused ? 'paused' : 'playing') : G.scene;
      return {
        scene: scene, scores: [G.scores[0], G.scores[1]], round: G.round, scoring: scoringEndless() ? 'endless' : 'match', target: T.pointsToWin,
        arena: G.arenaId, phase: G.phase, stars: G.f.map(function (f) { return f.stars; }), allScores: G.scores.slice(),
        players: G.players.map(function (p) { return p ? (p.type === 'cpu' ? 'cpu-' + p.level : p.type) : null; }), starsToWin: G.starsToWin
      };
    }
  };

  BB.game = { update: update, startFromTitle: startFromTitle, startMatch: startMatch, startRound: startRound, toTitle: toTitle, hurt: hurt,
    scoringEndless: scoringEndless, loadTuning: loadTuning, MENU: MENU, ARENA_IDS: ARENA_IDS };

  loadTuning(true).then(function () {
    if (BB.Render) BB.Render.init();
    requestAnimationFrame(frame);
  });
})();
