// What the player's presses do to his strikes: with empty hands and with the axe, how many strikes one, two and three
// presses give at a slime and at nothing (no more than were pressed), which set of strikes plays (a set tried with
// `?strike=` is his only with a weapon in hand), and when a way to move or a roll pressed during a strike takes over
// (at the end of the strike now on, with no further strike).
//   npm run play -- "?fair" run=scripts/runs/strike-input.js
const { PLACEHOLDER_TOOLS } = await import('/src/game/hero/equipment.ts');
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
const tap = (code) => { key(code, true); go(1 / 60); key(code, false); };
const q = new URLSearchParams(location.search);
const ROLL = q.get('roll') ?? 'Space';
const home = { x: g.body.x, y: g.body.y, z: g.body.z };
const out = {};
const settle = () => { for (let i = 0; i < 400 && g.controller.state !== 'idle'; i++) go(1 / 60); };
const toSlime = () => { const one = [...g.slimes.list].sort((a, b) => Math.hypot(a.body.x - g.body.x, a.body.z - g.body.z) - Math.hypot(b.body.x - g.body.x, b.body.z - g.body.z))[0]; g.teleport(one.body.x, g.body.y, one.body.z - one.body.radius - 0.9); g.setCamera(Math.PI, 0.2, 4); go(0.2); key('KeyW', true); go(0.05); key('KeyW', false); go(0.5); };
// `presses` taps of attack `gap` seconds apart, then nothing: the strikes that began, and anything pressed after.
const run = (name, { slime, presses, gap = 0.3, then }) => {
  settle();
  if (slime) toSlime(); else { g.teleport(home.x, home.y, home.z); go(0.8); }
  const log = []; let was = '', t = 0, next = 0, n = 0, wasTime = 1, pressedThen = -1, tookOver = null, strikes = 0, longest = 0, began = 0;
  for (let i = 0; i < 60 * 6; i++) {
    if (n < presses && t >= next) { tap('KeyJ'); n++; next = t + gap; t += 1 / 60; }
    if (then && pressedThen < 0 && n === presses && g.controller.state === 'attack' && g.controller.time > 0.15) { key(then, true); pressedThen = t; }
    if (then && pressedThen >= 0 && t > pressedThen + 0.5) key(then, false);
    go(1 / 60); t += 1 / 60;
    const s = g.controller.state;
    if (s === 'attack' && (was !== 'attack' || g.controller.time < wasTime - 0.2)) { strikes++; began = t; log.push(`strike ${g.controller.comboStep + 1} @${t.toFixed(2)}`); }
    if (s === 'attack') longest = Math.max(longest, t - began);
    if (then && pressedThen >= 0 && tookOver === null && s !== 'attack') tookOver = `${s} ${(t - pressedThen).toFixed(2)} s after the press, the strike ${(wasTime * 100).toFixed(0)}% through`;
    wasTime = s === 'attack' ? g.controller.time : 1; was = s;
    if (s !== 'attack' && n === presses && t > next + 2.5) break;
  }
  if (then) key(then, false);
  out[name] = `${presses} presses -> ${strikes} strikes (${log.join(', ')}), the longest ${longest.toFixed(2)} s` + (then ? `; ${then}: ${tookOver}` : '');
};
out['tried set while his hands are empty'] = JSON.stringify(window.__STRIKE__?.map((s) => !!s) ?? 'none');
run('fists at nothing, 1', { presses: 1 });
run('fists at a slime, 2', { slime: true, presses: 2 });
g.equipment.carry(PLACEHOLDER_TOOLS.find((t) => t.id === 'axe')); g.animator.setObstacles(g.equipment.obstacles());
for (let k = 0; k < 6 && g.equipment.held !== 'axe'; k++) { tap('KeyQ'); for (let i = 0; i < 400 && g.toolSwitch; i++) go(1 / 60); go(0.3); }
go(0.3);
out['tried set with the axe'] = JSON.stringify(window.__STRIKE__?.map((s) => !!s) ?? 'none');
run('axe at nothing, 1', { presses: 1 });
run('axe at a slime, 1', { slime: true, presses: 1 });
run('axe at a slime, 2', { slime: true, presses: 2 });
run('axe at a slime, 3', { slime: true, presses: 3 });
run('axe at a slime, 2 then W', { slime: true, presses: 2, then: 'KeyW' });
run('axe at a slime, 2 then roll', { slime: true, presses: 2, then: ROLL });
return out;
