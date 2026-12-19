# 🦊 Bump Brawl

**Bump the ledge under your rival, stomp their head, steal their star - a 1-4 player couch platform brawl made for the living-room TV.**

![Bump Brawl - the Meadow arena with four CPU fighters](screenshot.png)

A single-screen platform battle with a wraparound screen. Bump ledges from below to daze rivals and flip critters, stomp
heads to knock stars loose, kick flipped critters for coins. First to 5 stars takes the round. Empty seats are filled by CPUs
that plan their jumps with the game's own physics. Original characters (Fennel the fox, Bruno the bear, Moss the frog,
Clover the bunny), pixel art and music - all drawn and synthesized in code, no image or sound files.

## Quick start
- **Open `index.html` in Chrome or Edge.** That's it - no install, no build, no internet needed.
- For live tuning (`tuning.json` re-read while it runs), serve the folder instead: `python3 -m http.server 8000` and open http://localhost:8000.
- Put the browser full screen (F11) on the TV and plug in controllers.

## How to play
- **Players:** 1-4 humans, any mix of controllers and keyboard; CPUs fill the rest (title setting, solo always gets at least one).
- **Title:** A joins (B leaves), Start begins. Up/down picks a setting, left/right changes it. A controller pressing A mid-match joins next round.
- **Controller:** stick/D-pad move · **A** jump (hold = higher) · **B / X / RB / RT** hold to run, press to throw a spark · **Start** pause (then A resume, Y restart, B title).
- **Keyboard:** P1 A/D move, W or Space jump, Left Shift or F run/throw. P2 arrows, Up jump, Right Shift or Enter run/throw. Title: Space joins P1, Enter joins P2, Esc starts. In game: Esc pause, R restart, T title.
- **Rules:** touch a star = +1. Stomp a rival = they drop a star. Bump from below = rivals get dizzy, critters flip over. Touch an upright critter = knocked out (you drop a star). Kick flipped critters for coins; 5 coins = a star.
  The purple **Quake block** shakes the whole screen; **spark jars** give 3 throws; **embers** drift in after 35 s; after 100 s **Star Rush** floats up to 3 stars at once.
- **Arenas:** Meadow, Ice Cavern (slidey), Lava Works (lava pit), Bounce Hall (springs).

## How it works
Plain HTML5 canvas + JavaScript, no libraries: `audio.js` (Web Audio sound effects and an original music loop), `input.js`
(keyboard + Gamepad API), `game.js` (rules, physics, rounds, menus), `render.js` (pixel art in a 512x288 buffer scaled to the screen),
`ai.js` (CPU players: each round they simulate every jump and walk-off to build a ledge graph, then route over it with Dijkstra
to stars, rivals, critters and coins).

## Config
- `tuning.json`: physics, rules, critter and item timing, colours, volumes, CPU skill and the title defaults. With a local server it is re-read on the `tuning-changed` event without resetting the round.
- Scoring is endless by default. For "first to N rounds" (a stats screen at the end), run `localStorage.setItem('tvgames.scoring', 'match')` in the browser console.
- `window.gameHooks` (pause, resume, restart, state) is there for test scripts.

## Tests (optional)
Headless, muted Chrome via `playwright-core` (`npm i playwright-core` somewhere, then `export PWCORE=<that>/node_modules/playwright-core`; `CHROME=` points at your Chrome binary):
- `node test/sim.js . '{"rounds":20,"levels":["hard","normal"],"arena":"random"}'` - all-CPU balance and crash runs (wins per seat, stomps, knockouts, frame time).
- `node test/shots.js . /tmp/bump-brawl-shots` - screenshots of the title, every arena, pause and match end.

## Ideas welcome - open an issue
New arena layouts, critters, power-ups, balance notes from real couch sessions - open an issue or a PR.
