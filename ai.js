'use strict';
// Bump Brawl - CPU players.
// Navigation: at the start of each round the arena's ledges ("segments") are found, then every jump and
// walk-off from every tile is simulated with the game's own physics to learn which ledge it lands on.
// A CPU picks a goal (stars, rivals to stomp or bump, flipped critters to kick, coins, spark jars, the
// quake block), routes there over that jump graph, and dodges critters and embers on the way.
(function () {
  const BB = window.BB = window.BB || {};
  const TS = 16;
  let NAV = null;

  function standable(G, c, r) { return BB.solidAt(c, r) && !BB.solidAt(c, r - 1) && r > 0; }

  function buildSegments(G) {
    const COLS = BB.COLS, ROWS = BB.ROWS;
    const segOf = []; const segs = [];
    for (let r = 0; r < ROWS; r++) {
      segOf.push(new Array(COLS).fill(-1));
      let c = 0;
      while (c < COLS) {
        if (!standable(G, c, r)) { c++; continue; }
        const cols = [];
        while (c < COLS && standable(G, c, r)) { cols.push(c); c++; }
        segs.push({ id: segs.length, r: r, cols: cols, edges: [] });
        for (const cc of cols) segOf[r][cc] = segs.length - 1;
      }
      // merge a run touching both screen edges (wraps around)
      const a = segOf[r][0], z = segOf[r][COLS - 1];
      if (a >= 0 && z >= 0 && a !== z) {
        const sa = segs[a], sz = segs[z];
        sz.cols = sz.cols.concat(sa.cols); sa.merged = z;
        for (const cc of sa.cols) segOf[r][cc] = z;
        sa.cols = [];
      }
    }
    return { segs: segs.filter(function (s) { return s.cols.length; }), all: segs, segOf: segOf };
  }

  function simulate(G, nav, startCol, r, dir, jump) {
    const T = BB.T;
    const body = { x: startCol * TS + 2, y: r * TS - 15, w: 12, h: 15, vx: jump ? 0 : dir * T.runSpeed, vy: jump ? -T.jumpVel : 0, onGround: !jump, groundRow: r };
    if (!jump) body.x = startCol * TS + 2 + dir * 6;
    const dt = 1 / 60;
    let t = 0, left = false;
    while (t < 2.2) {
      t += dt;
      const target = dir * T.runSpeed;
      const acc = body.onGround ? T.groundAccel : T.airAccel;
      body.vx += Math.max(-acc * dt, Math.min(acc * dt, target - body.vx));
      body.vy = Math.min(T.maxFall, body.vy + T.gravity * dt);
      BB.moveBody(body, dt);
      if (body.y > BB.H) return null;
      if (G.arenaId === 'lava' && body.y + body.h > 17 * TS - 1 && BB.tileAt(Math.floor((body.x + 6) / TS), 17) === 'L') return null;
      if (!body.onGround) left = true;
      if (body.onGround && left) {
        const c = Math.floor((body.x + 6) / TS) % BB.COLS;
        if (BB.tileAt(c, body.groundRow) === 'S') { body.vy = -T.springVel; body.onGround = false; continue; }
        const seg = nav.segOf[body.groundRow] ? nav.segOf[body.groundRow][(c + BB.COLS) % BB.COLS] : -1;
        if (seg < 0) {
          // landed on a tile edge; look at the neighbours
          const c2 = Math.floor((body.x + 1) / TS), c3 = Math.floor((body.x + 11) / TS);
          const s2 = nav.segOf[body.groundRow][(c2 + BB.COLS) % BB.COLS], s3 = nav.segOf[body.groundRow][(c3 + BB.COLS) % BB.COLS];
          const s = s2 >= 0 ? s2 : s3;
          return s >= 0 ? { to: s, t: t, x: body.x } : null;
        }
        return { to: seg, t: t, x: body.x };
      }
      if (!jump && body.onGround && !left && t > 0.6) return null;
    }
    return null;
  }

  function prepare(G) {
    const t0 = performance.now();
    const nav = buildSegments(G);
    const T = BB.T;
    for (const s of nav.segs) {
      const seen = {};
      const add = function (e) {
        if (!e || e.to === s.id) return;
        const k = e.to + ':' + e.startCol + ':' + e.dir + ':' + e.jump;
        if (seen[k]) return; seen[k] = 1;
        s.edges.push(e);
      };
      for (const c of s.cols) {
        for (const dir of [-1, 0, 1]) {
          const res = simulate(G, nav, c, s.r, dir, true);
          if (res) add({ to: res.to, startCol: c, dir: dir, jump: true, t: res.t, landX: res.x });
        }
      }
      // walk off both ends
      const first = s.cols[0], last = s.cols[s.cols.length - 1];
      for (const pair of [[first, -1], [last, 1]]) {
        if (BB.solidAt(pair[0] + pair[1], s.r)) continue;
        const res = simulate(G, nav, pair[0], s.r, pair[1], false);
        if (res) add({ to: res.to, startCol: pair[0], dir: pair[1], jump: false, t: res.t, landX: res.x });
      }
    }
    void T;
    nav.buildMs = performance.now() - t0;
    NAV = nav;
    BB.NAV = nav;
  }

  function colOf(x) { return ((Math.floor(x / TS) % BB.COLS) + BB.COLS) % BB.COLS; }
  function segUnder(f) {
    if (!NAV) return -1;
    if (f.onGround) {
      const c = colOf(f.x + f.w / 2);
      const s = NAV.segOf[f.groundRow] ? NAV.segOf[f.groundRow][c] : -1;
      if (s >= 0) return s;
      const s2 = NAV.segOf[f.groundRow][colOf(f.x + 1)], s3 = NAV.segOf[f.groundRow][colOf(f.x + f.w - 1)];
      return s2 >= 0 ? s2 : s3;
    }
    return -1;
  }
  // the ledge directly below a point (for items and airborne rivals)
  function segBelow(x, y) {
    const c = colOf(x);
    for (let r = Math.max(1, Math.floor(y / TS)); r < BB.ROWS; r++) {
      const s = NAV.segOf[r][c];
      if (s >= 0) return s;
      if (BB.solidAt(c, r)) return -1;
    }
    return -1;
  }
  function seg(id) { return NAV.all[id]; }

  // Dijkstra over ledges; cost = edge flight time + running time to the take-off tile.
  function route(fromSeg, fromX, toSeg, T) {
    if (fromSeg === toSeg) return { first: null, cost: 0 };
    const best = {}; const prev = {}; const atX = {};
    best[fromSeg] = 0; atX[fromSeg] = fromX;
    const open = [fromSeg];
    while (open.length) {
      let bi = 0; for (let i = 1; i < open.length; i++) if (best[open[i]] < best[open[bi]]) bi = i;
      const cur = open.splice(bi, 1)[0];
      if (cur === toSeg) break;
      const s = seg(cur);
      for (const e of s.edges) {
        const run = Math.abs(BB.dxWrap(atX[cur], e.startCol * TS + 8)) / T.runSpeed;
        const c = best[cur] + run + e.t + (e.jump ? 0.15 : 0);
        if (best[e.to] === undefined || c < best[e.to]) {
          best[e.to] = c; prev[e.to] = { from: cur, e: e }; atX[e.to] = e.landX + 6;
          if (open.indexOf(e.to) < 0) open.push(e.to);
        }
      }
    }
    if (best[toSeg] === undefined) return null;
    let n = toSeg, first = null;
    while (n !== fromSeg) { first = prev[n].e; n = prev[n].from; }
    return { first: first, cost: best[toSeg] };
  }

  function skillOf(f) {
    const T = BB.T;
    return f.level === 'hard' ? T.cpuSkillHard : f.level === 'easy' ? T.cpuSkillEasy : T.cpuSkillNormal;
  }

  function newBrain(f) {
    return { goal: null, decideT: 0, plan: null, edge: null, stuckT: 0, lastX: f.x, airDir: 0, jumpHoldT: 0, lastSeg: -1, dodgeT: 0, wantThrow: false };
  }

  // ---------- goal choice ----------
  function chooseGoal(f, G, br, sk) {
    const T = BB.T;
    const mySeg = segUnder(f);
    if (mySeg < 0) return br.goal;
    const fx = f.x + f.w / 2;
    const cands = [];
    const cost = function (x, y) {
      const s = segBelow(x, y);
      if (s < 0) return null;
      const r = route(mySeg, fx, s, T);
      if (!r) return null;
      const lastRun = Math.abs(BB.dxWrap(s === mySeg ? fx : (r.first ? r.first.landX : fx), x)) / T.runSpeed;
      return { seg: s, c: r.cost + lastRun };
    };
    const leader = Math.max.apply(null, G.f.map(function (o) { return o.stars; }));
    for (const it of G.items) {
      if (it.appear > 0.3) continue;
      let v = 0;
      if (it.kind === 'star') v = it.loose ? 12 : 10;
      else if (it.kind === 'coin') v = 1.5 + f.coins * 0.6;
      else if (it.kind === 'jar') v = f.sparks > 0 ? 0 : 4;
      if (!v) continue;
      const c = cost(it.x + 6, it.y + 6);
      if (!c) continue;
      // someone else much closer? less worth it
      let rival = 0;
      for (const o of G.f) if (o !== f && o.state === 'ok' && Math.abs(BB.dxWrap(o.x, it.x)) + Math.abs(o.y - it.y) < 40) rival = 1;
      cands.push({ type: 'item', ref: it, seg: c.seg, x: it.x + 6, score: v / (1 + c.c * 1.6) * (rival ? 0.6 : 1) });
    }
    for (const o of G.f) {
      if (o === f || o.state !== 'ok') continue;
      const grounded = segUnder(o);
      const s = grounded >= 0 ? grounded : segBelow(o.x + 6, o.y + 15);
      if (s < 0) continue;
      const r = route(mySeg, fx, s, T);
      if (!r) continue;
      let v = 1.2 + o.stars * 1.6 + (o.stars === leader && leader > 0 ? 2 : 0) + (o.stars >= G.starsToWin - 1 ? 4 * sk : 0);
      if (o.stun > 0) v += 3;
      if (o.stompImmune > 0 || o.invuln > 0) v *= 0.3;
      if (o.stars === 0) v *= 0.4;
      cands.push({ type: 'rival', ref: o, seg: s, x: o.x + 6, score: v / (1 + r.cost * 1.4) });
    }
    for (const cr of G.critters) {
      if (cr.state === 'flipped' && cr.onGround && cr.flipT > 0.8) {
        const s = segBelow(cr.x + 7, cr.y + 10);
        if (s < 0) continue;
        const r = route(mySeg, fx, s, T);
        if (!r) continue;
        cands.push({ type: 'kick', ref: cr, seg: s, x: cr.x + 7, score: (2 + f.coins * 0.5) / (1 + r.cost * 1.6) });
      } else if (cr.state === 'walk' && cr.onGround && sk > 0.3) {
        // bump it from the ledge below
        const above = cr.groundRow;
        const c = colOf(cr.x + 7);
        let below = -1;
        for (let r = above + 1; r < BB.ROWS; r++) { const sg = NAV.segOf[r][c]; if (sg >= 0) { below = sg; break; } }
        if (below < 0 || seg(below).r - above > 5) continue;
        const rt = route(mySeg, fx, below, T);
        if (!rt) continue;
        cands.push({ type: 'bumpCritter', ref: cr, seg: below, x: cr.x + 7, score: 1.6 * sk / (1 + rt.cost * 1.6) });
      }
    }
    // quake block
    if (G.quakeUses > 0 && sk > 0.5) {
      let upright = 0, rivalsDown = 0;
      for (const cr of G.critters) if (cr.state === 'walk' && cr.onGround) upright++;
      for (const o of G.f) if (o !== f && o.state === 'ok' && o.onGround && o.stars > 0) rivalsDown++;
      if (upright >= 3 || (rivalsDown >= 2 && upright >= 1)) {
        for (let r = 1; r < BB.ROWS; r++) for (let c = 0; c < BB.COLS; c++) if (G.grid[r][c] === 'Q') {
          let below = -1;
          for (let rr = r + 1; rr < BB.ROWS; rr++) { const sg = NAV.segOf[rr][c]; if (sg >= 0) { below = sg; break; } }
          if (below < 0) continue;
          const rt = route(mySeg, fx, below, T);
          if (rt) cands.push({ type: 'quake', seg: below, x: c * TS + 8, qr: r, score: (upright + rivalsDown * 2) * 0.8 / (1 + rt.cost * 1.5) });
        }
      }
    }
    if (!cands.length) return { type: 'wander', seg: mySeg, x: Math.random() * BB.W, score: 0 };
    cands.sort(function (a, b) { return b.score - a.score; });
    // weaker CPUs sometimes take a worse choice
    if (Math.random() > sk && cands.length > 1 && Math.random() < 0.4) return cands[1];
    return cands[0];
  }

  // ---------- per-frame thinking ----------
  function think(f, G, dt) {
    const T = BB.T;
    const inp = { mx: 0, jumpDown: false, jumpPressed: false, runDown: true, actPressed: false };
    if (!NAV) return inp;
    const br = f.ai || (f.ai = newBrain(f));
    const sk = skillOf(f);
    if (f.level === 'easy') inp.runDown = false;
    if (f.state === 'cloud') { if (Math.random() < dt * 2) inp.mx = Math.random() < 0.5 ? -1 : 1; return inp; }
    if (f.state !== 'ok' || f.stun > 0) { br.edge = null; return inp; }
    const fx = f.x + f.w / 2, fy = f.y + f.h;
    const mySeg = segUnder(f);

    // keep holding a jump for the simulated duration
    if (br.jumpHoldT > 0) { br.jumpHoldT -= dt; inp.jumpDown = true; }

    br.decideT -= dt;
    if (br.decideT <= 0 && mySeg >= 0) {
      br.goal = chooseGoal(f, G, br, sk);
      br.decideT = 0.12 + (1 - sk) * 0.45 + Math.random() * 0.1;
      // how sharp this CPU is until the next decision: weaker ones miss threats and chances
      br.alert = Math.random() < 0.25 + sk * 0.72;
      br.aggr = Math.random() < 0.15 + sk * 0.8;
      br.slop = (1 - sk) * (Math.random() * 14);
    }
    const goal = br.goal;
    // track moving goals
    if (goal && goal.ref) {
      const r = goal.ref;
      if (r.remove || r.dead || (goal.type === 'rival' && r.state !== 'ok') || (goal.type === 'kick' && r.state !== 'flipped') || (goal.type === 'bumpCritter' && r.state !== 'walk')) { br.goal = null; br.decideT = 0; }
      else goal.x = r.x + (r.w || 12) / 2;
    }

    // ---- airborne: steer ----
    if (!f.onGround) {
      if (br.edge) inp.mx = br.edge.dir;
      // steer onto a rival's head when falling near one
      for (const o of G.f) {
        if (o === f || o.state !== 'ok' || o.stompImmune > 0 || o.invuln > 0) continue;
        const dx = BB.dxWrap(fx, o.x + 6), dy = o.y - fy;
        if (f.vy > -50 && dy > -4 && dy < 90 && Math.abs(dx) < 50 * (0.5 + sk) && br.aggr) { inp.mx = Math.abs(dx) > 3 ? Math.sign(dx) : 0; inp.jumpDown = true; }
      }
      // avoid landing on an upright thorn critter
      for (const cr of G.critters) {
        if (cr.state !== 'walk' || cr.kind !== 'thorn') continue;
        const dx = BB.dxWrap(fx, cr.x + 7), dy = cr.y - fy;
        if (f.vy > 0 && dy > -2 && dy < 50 && Math.abs(dx) < 18 && br.alert) inp.mx = dx > 0 ? -1 : 1;
      }
      return inp;
    }
    br.edge = null;
    if (mySeg < 0 || !goal) return inp;

    // ---- danger on my ledge: critters and embers coming at me ----
    for (const cr of G.critters) {
      if (cr.state !== 'walk' || cr.emerge > 0) continue;
      const dx = BB.dxWrap(fx, cr.x + 7);
      const sameLevel = Math.abs(cr.y + cr.h - fy) < 10;
      const coming = (cr.dir > 0 && dx < 0) || (cr.dir < 0 && dx > 0) || Math.abs(dx) < 16;
      if (sameLevel && coming && Math.abs(dx) < 34 + sk * 10) {
        br.threatT = (br.threatT || 0) + dt;
        if (br.alert && br.threatT > (1 - sk) * 0.3) {
          br.threatT = 0;
          // jump over it (towards it, landing past it), or on it if it's stompable
          inp.jumpPressed = true; inp.jumpDown = true; br.jumpHoldT = 0.3; inp.mx = Math.sign(dx) || 1;
          br.edge = { dir: inp.mx };
          return inp;
        }
      }
      // under a walking critter: bump it
      const above = fy - (cr.y + cr.h);
      if (above > 40 && above < 80 && Math.abs(dx) < 8 && sk > 0.3 && br.aggr) { inp.jumpPressed = true; inp.jumpDown = true; br.jumpHoldT = 0.4; return inp; }
    }
    for (const e of G.embers) {
      const dx = BB.dxWrap(fx, e.x), dy = e.y - (f.y + 7);
      if (Math.abs(dy) < 18 && Math.abs(dx) < 50 && Math.sign(dx) === -e.dir && br.alert) { inp.mx = -Math.sign(dx); return inp; }
    }

    // ---- throw sparks at a rival on my level ----
    if (f.sparks > 0) {
      for (const o of G.f) {
        if (o === f || o.state !== 'ok' || o.invuln > 0) continue;
        const dx = BB.dxWrap(fx, o.x + 6);
        if (Math.abs(o.y + o.h - fy) < 10 && Math.abs(dx) < 140 && Math.sign(dx) === f.face && br.aggr && Math.random() < 0.1) { inp.actPressed = true; break; }
      }
    }

    // ---- go to the goal ----
    const gx = goal.x;
    if (goal.seg === mySeg || goal.seg < 0) {
      const dx = BB.dxWrap(fx, gx);
      if (goal.type === 'rival') {
        const o = goal.ref;
        const dy = o.y + o.h - fy;
        if (Math.abs(dy) < 6) {
          // same level: run at them and jump to land on their head
          inp.mx = Math.sign(dx) || f.face;
          const sp = Math.abs(f.vx);
          if (Math.abs(dx) < 40 + sp * 0.45 && Math.abs(dx) > 20 && br.aggr) { inp.jumpPressed = true; inp.jumpDown = true; br.jumpHoldT = 0.45; br.edge = { dir: inp.mx }; }
        } else if (dy < -40 && dy > -90) {
          // they're on the ledge above: get under and bump
          inp.mx = Math.abs(dx) > 4 ? Math.sign(dx) : 0;
          if (Math.abs(dx) < 10 && o.onGround) { inp.jumpPressed = true; inp.jumpDown = true; br.jumpHoldT = 0.4; }
        } else inp.mx = Math.abs(dx) > 4 ? Math.sign(dx) : 0;
      } else if (goal.type === 'bumpCritter' || goal.type === 'quake') {
        inp.mx = Math.abs(dx) > 3 ? Math.sign(dx) : 0;
        if (Math.abs(dx) < 7 && Math.abs(f.vx) < 60) { inp.jumpPressed = true; inp.jumpDown = true; br.jumpHoldT = 0.4; }
      } else if (goal.type === 'item' && goal.ref && goal.ref.y + 12 < fy - 30) {
        // floating item above the ledge: get under it and jump
        inp.mx = Math.abs(dx) > 3 ? Math.sign(dx) : 0;
        if (Math.abs(dx) < 10) { inp.jumpPressed = true; inp.jumpDown = true; br.jumpHoldT = 0.2; }
      } else {
        inp.mx = Math.abs(dx) > 3 ? Math.sign(dx) : 0;
        if (goal.type === 'wander' && Math.abs(dx) < 6) br.decideT = 0;
      }
    } else {
      const r = route(mySeg, fx, goal.seg, T);
      if (!r || !r.first) { br.goal = null; br.decideT = 0; return inp; }
      const e = r.first;
      const sx = e.startCol * TS + 8;
      const dx = BB.dxWrap(fx, sx);
      if (!e.jump) {
        // walk off the end
        inp.mx = Math.abs(dx) > 10 ? Math.sign(dx) : e.dir;
        br.edge = e;
      } else if (Math.abs(dx) > 4 + (br.slop || 0)) {
        inp.mx = Math.sign(dx);
        if (Math.abs(dx) < 24 && Math.abs(f.vx) > 80) inp.mx = 0;   // brake
      } else if (Math.abs(f.vx) < 45 + (br.slop || 0) * 6) {
        // a careful CPU waits if a critter is about to be where it lands
        if (br.alert && sk > 0.5) {
          const lx = e.landX + 6, ly = seg(e.to).r * TS;
          for (const cr of G.critters) if (cr.state === 'walk' && Math.abs(BB.dxWrap(lx, cr.x + 7 + cr.dir * 30)) < 26 && Math.abs(cr.y + cr.h - ly) < 6) return inp;
        }
        inp.jumpPressed = true; inp.jumpDown = true; br.jumpHoldT = 0.6; inp.mx = e.dir; br.edge = e;
      }
    }
    // stuck? hop
    br.stuckT = Math.abs(f.x - br.lastX) < 0.5 && inp.mx !== 0 ? br.stuckT + dt : 0;
    br.lastX = f.x;
    if (br.stuckT > 1.2) { inp.jumpPressed = true; inp.jumpDown = true; br.jumpHoldT = 0.5; br.stuckT = 0; br.decideT = 0; }
    return inp;
  }

  BB.AI = { prepare: prepare, think: think, route: route };
})();
