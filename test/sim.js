// Headless balance + crash test for Bump Brawl (muted, nothing drawn).
// Every seat is a CPU. Runs the game logic as fast as it goes, round after round.
// Usage: PWCORE=<dir>/node_modules/playwright-core node test/sim.js . '<json config>'
//   config: { rounds, levels: ['hard','normal',...] (one per seat, 2-4), arena: 'random'|'meadow'|..., critters, stars }
const { chromium } = require(process.env.PWCORE || 'playwright-core');
const http = require('http'), fs = require('fs'), path = require('path');
const dir = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const cfg = Object.assign({ rounds: 20, levels: ['normal', 'normal'], arena: 'random', critters: 'normal', stars: 5 }, JSON.parse(process.argv[3] || '{}'));
const srv = http.createServer((q, r) => {
  const f = path.join(dir, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html'));
  fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.json') ? 'application/json' : 'text/javascript' }); r.end(b); });
}).listen(0, async () => {
  const port = srv.address().port;
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--mute-audio'] });
  const p = await b.newPage({ viewport: { width: 640, height: 360 } });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e)));
  p.on('console', m => { if (m.type() === 'warning' || m.type() === 'error') errs.push(m.text()); });
  await p.addInitScript(() => { window.requestAnimationFrame = function () { return 0; }; });
  await p.goto(`http://127.0.0.1:${port}/`);
  await p.waitForTimeout(600);
  const res = await p.evaluate(async (cfg) => {
    const G = BB.G, g = BB.game;
    G.silent = true;
    G.players = [null, null, null, null];
    cfg.levels.forEach((lv, i) => { G.players[i] = { type: 'cpu', pad: -1, level: lv }; });
    Object.assign(G.settings, { arena: cfg.arena, critters: cfg.critters, stars: cfg.stars, music: false });
    g.startMatch();
    const out = { rounds: [], errors: [], nav: [] };
    let recorded = false, steps = 0; const dt = 1 / 60, times = [];
    let lastRound = 0;
    while (out.rounds.length < cfg.rounds && steps < cfg.rounds * 60 * 400) {
      if (G.round !== lastRound) { lastRound = G.round; out.nav.push(+(BB.NAV.buildMs || 0).toFixed(1)); }
      const t0 = performance.now();
      try { g.update(dt); } catch (e) { out.errors.push(String(e && e.stack || e)); if (out.errors.length > 5) break; }
      times.push(performance.now() - t0); steps++;
      if (G.phase === 'fight' && G.fightT > 400) { out.rounds.push({ winner: -1, time: 400, arena: G.arenaId, stuck: true, stars: G.f.map(f => f.stars) }); g.startRound(); continue; }
      if (G.phase === 'result' && !recorded) {
        recorded = true;
        out.rounds.push({ winner: G.roundWinner, time: +G.fightT.toFixed(1), arena: G.arenaId, rush: G.rush, stars: G.f.map(f => f.stars),
          stats: G.f.map(f => Object.assign({}, f.stats)) });
      }
      if (G.phase !== 'result') recorded = false;
      if (G.scene === 'over') g.startMatch();
      if (steps % 600 === 0) await new Promise(r => setTimeout(r, 0));
    }
    times.sort((a, b) => a - b);
    out.p50 = times[Math.floor(times.length * 0.5)]; out.p99 = times[Math.floor(times.length * 0.99)]; out.max = times[times.length - 1];
    out.simMinutes = +(steps / 3600).toFixed(1);
    out.gstats = G.stats;
    return out;
  }, cfg);
  const wins = {}, byArena = {}, tot = { stomps: 0, stolen: 0, bumps: 0, kicks: 0, hurts: 0, stars: 0 };
  let time = 0, rush = 0, stuck = 0;
  for (const r of res.rounds) {
    const k = r.winner >= 0 ? 'P' + (r.winner + 1) + '-' + cfg.levels[r.winner] : 'none';
    wins[k] = (wins[k] || 0) + 1; time += r.time; if (r.rush) rush++; if (r.stuck) stuck++;
    const a = byArena[r.arena] = byArena[r.arena] || { n: 0, t: 0 }; a.n++; a.t += r.time;
    if (r.stats) for (const s of r.stats) for (const k2 in tot) tot[k2] += s[k2];
  }
  for (const a in byArena) byArena[a] = { n: byArena[a].n, avgSec: +(byArena[a].t / byArena[a].n).toFixed(1) };
  const n = res.rounds.length || 1;
  const seats = cfg.levels.map((lv, i) => { const o = { seat: 'P' + (i + 1) + '-' + lv }; for (const k2 in tot) o[k2] = 0;
    for (const r of res.rounds) if (r.stats) for (const k2 in tot) o[k2] += r.stats[i][k2];
    for (const k2 in tot) if (k2 !== 'seat') o[k2] = +(o[k2] / n).toFixed(1); return o; });
  for (const k in tot) tot[k] = +(tot[k] / n).toFixed(1);
  console.log(JSON.stringify({ cfg, wins, avgRoundSec: +(time / n).toFixed(1), maxRoundSec: Math.max(...res.rounds.map(r => r.time)), starRush: rush, stuck,
    perRound: tot, seats, byArena, hurtsBy: res.gstats && res.gstats.hurts, updateMs: { p50: +res.p50.toFixed(2), p99: +res.p99.toFixed(2), max: +res.max.toFixed(1) },
    navBuildMs: res.nav.slice(0, 6), simMinutes: res.simMinutes, errors: res.errors.concat(errs).filter(e => !/404/.test(e)).slice(0, 8) }, null, 0));
  await b.close(); srv.close();
});
