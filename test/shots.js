// Screenshots of Bump Brawl in headless Chrome (muted, fake gamepads): title, joining, each arena in play, pause, match end.
// Usage: PWCORE=<dir>/node_modules/playwright-core node test/shots.js . <outDir>
const { chromium } = require(process.env.PWCORE || 'playwright-core');
const http = require('http'), fs = require('fs'), path = require('path');
const dir = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const out = process.argv[3] || '/tmp';
const srv = http.createServer((q, r) => {
  const f = path.join(dir, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html'));
  fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.json') ? 'application/json' : 'text/javascript' }); r.end(b); });
}).listen(0, async () => {
  const port = srv.address().port;
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--mute-audio'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e)));
  p.on('console', m => { if (m.type() === 'warning' || m.type() === 'error') errs.push(m.text()); });
  await p.addInitScript(() => {
    const mk = i => ({ index: i, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) });
    window.__pads = [mk(0), mk(1)];
    navigator.getGamepads = () => window.__pads;
  });
  await p.goto(`http://127.0.0.1:${port}/`);
  await p.waitForTimeout(700);
  const shot = async n => p.screenshot({ path: path.join(out, n + '.png') });
  const press = async (i, btn) => { await p.evaluate(([i, btn]) => { window.__pads[i].buttons[btn].pressed = true; }, [i, btn]); await p.waitForTimeout(80);
    await p.evaluate(([i, btn]) => { window.__pads[i].buttons[btn].pressed = false; }, [i, btn]); await p.waitForTimeout(80); };
  await shot('01-title');
  await press(0, 0); await press(1, 0);
  await press(0, 13); await press(0, 15);   // CPU LEVEL -> hard
  await shot('02-title-2p');
  await press(0, 9);   // start
  await p.waitForTimeout(400);
  await shot('03-countdown');
  const arenas = (process.env.ARENAS || 'meadow,ice,lava,bounce').split(',');
  for (let k = 0; k < arenas.length; k++) {
    await p.evaluate(([a]) => {
      window.CPU_HUMANS = true; window.__forceArena = a;
      BB.G.players[2] = BB.G.players[2] || { type: 'cpu', pad: -1, level: 'normal' };
      BB.G.players[3] = BB.G.players[3] || { type: 'cpu', pad: -1, level: 'easy' };
      for (let i = 0; i < 2; i++) BB.G.players[i] = { type: 'cpu', pad: -1, level: 'hard' };
      BB.game.startRound();
    }, [arenas[k]]);
    await p.waitForTimeout(Number(process.env.WAIT || 14000));
    await shot('1' + k + '-' + arenas[k]);
  }
  await p.evaluate(() => window.gameHooks.pause());
  await p.waitForTimeout(300);
  await shot('20-paused');
  await p.evaluate(() => { window.gameHooks.resume(); localStorage.setItem('tvgames.scoring', 'match'); const G = BB.G; G.scores[1] = 2; G.f[1].stars = 4; G.f[1].stats.stomps = 9; });
  await p.evaluate(() => { const G = BB.G; G.f[1].stars = G.starsToWin; });
  await p.waitForTimeout(800);
  await shot('21-round-win');
  await p.waitForTimeout(4000);
  await shot('22-match-over');
  console.log(JSON.stringify(await p.evaluate(() => window.gameHooks.state())));
  console.log('errors:', errs.filter(e => !/404/.test(e)).slice(0, 10));
  await b.close(); srv.close();
});
