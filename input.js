'use strict';
// Bump Brawl - keyboard + Gamepad API polling with edge detection.
(function () {
  const BB = window.BB = window.BB || {};

  const GAME_KEYS = new Set([
    'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyQ', 'ShiftLeft', 'KeyF', 'KeyG',
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'NumpadEnter', 'ShiftRight', 'Slash',
    'Escape', 'KeyR', 'KeyT', 'KeyE', 'KeyF', 'KeyC', 'Period', 'Comma', 'ControlRight'
  ]);

  const down = new Set();
  const pressed = new Set();
  let pads = {};       // gamepad index -> snapshot for this frame
  const prev = {};     // gamepad index -> button states last frame
  const BUTTONS = 17;

  window.addEventListener('keydown', function (e) {
    const code = e.code || '';
    if (GAME_KEYS.has(code)) e.preventDefault();
    if (!e.repeat) pressed.add(code);
    down.add(code);
    if (BB.Audio) BB.Audio.unlock();
  });
  window.addEventListener('keyup', function (e) {
    const code = e.code || '';
    if (GAME_KEYS.has(code)) e.preventDefault();
    down.delete(code);
  });
  window.addEventListener('blur', function () { down.clear(); });
  window.addEventListener('gamepaddisconnected', function (e) {
    const idx = e && e.gamepad && typeof e.gamepad.index === 'number' ? e.gamepad.index : -1;
    if (idx >= 0) {
      delete pads[idx];
      delete prev[idx];
    }
  });

  function readButton(bt) {
    if (!bt) return false;
    if (typeof bt === 'object') return !!(bt.pressed || (typeof bt.value === 'number' && bt.value > 0.5));
    return Number(bt) > 0.5;
  }

  function poll() {
    let list = null;
    try {
      list = (navigator && typeof navigator.getGamepads === 'function') ? navigator.getGamepads() : null;
    } catch (e) {
      list = null;
    }
    const next = {};
    let anyPress = false;
    if (list) {
      for (let i = 0; i < list.length; i++) {
        const gp = list[i];
        if (!gp || !gp.connected) continue;
        const idx = typeof gp.index === 'number' ? gp.index : i;
        const btns = gp.buttons || [];
        const pv = prev[idx] || [];
        const d = new Array(BUTTONS);
        const j = new Array(BUTTONS);
        for (let b = 0; b < BUTTONS; b++) {
          const isDown = readButton(btns[b]);
          d[b] = isDown;
          j[b] = isDown && !pv[b];
          if (j[b]) anyPress = true;
        }
        prev[idx] = d;
        const ax = gp.axes || [];
        next[idx] = {
          index: idx,
          down: d,
          just: j,
          axes: [Number(ax[0]) || 0, Number(ax[1]) || 0]
        };
      }
    }
    for (const k in prev) {
      if (!next[k]) delete prev[k];
    }
    pads = next;
    if (anyPress && BB.Audio) BB.Audio.unlock();
  }

  function endFrame() { pressed.clear(); }

  BB.Input = {
    poll: poll,
    endFrame: endFrame,
    pad: function (idx) { return pads[idx] || null; },
    pads: function () {
      const out = [];
      for (const k in pads) out.push(pads[k]);
      out.sort(function (a, b) { return a.index - b.index; });
      return out;
    },
    keyDown: function (code) { return down.has(code); },
    keyPressed: function (code) { return pressed.has(code); }
  };
})();
