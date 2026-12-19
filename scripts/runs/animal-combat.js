// npm run play -- "?fair" run=scripts/runs/animal-combat.js size=1280x720
// Animals that fight back (docs/animal-combat.md), each one alone with the hero, in the real game:
//   boar_near     he stands 5 m from the boar and stays: it should snort (SNORT!), charge and throw him down.
//   boar_backs    he stands at 5 m until it snorts, then walks off: it should let him go, and not charge.
//   boar_angry    struck, then he walks away: it should be angry (GRRR!), come after him and land a blow.
//   boar_roll     struck, and he rolls as the charge reaches him: the charge should miss (WHOOSH).
//   slime         struck, and he stands: it should be angry, lunge and stagger him, never throw him.
//   rabbit        struck: it should run, far, and never land a blow.
//   faint         little health left, then the boar: he should faint, and wake in the cave mended.
// Each prints the words shown, the acts the animal went through, the blows taken, his health, and the distances.
// Shots in scratch/shots/: combat_<case>_<n> at the moments that matter, and combat__sheet.jpg.
const words = g.features.impactWords;
const shown = [];
const show = words.show.bind(words);
words.show = (word, at, kind) => {
  shown.push(`${kind}:${word ?? words.wordFor(kind)}`);
  // (wordFor moved the kind's turn on: give it back, so the word on the screen is the one logged.)
  return show(shown[shown.length - 1].split(':').slice(1).join(':'), at, kind);
};
const over = document.querySelector('canvas.impact-words');
let shotN = 0;
const grab = (name) => {
  const gl = g.renderer.domElement;
  const c = document.createElement('canvas');
  c.width = gl.width;
  c.height = gl.height;
  const x = c.getContext('2d');
  x.drawImage(gl, 0, 0);
  x.drawImage(over, 0, 0, c.width, c.height);
  shots[`combat_${String(shotN++).padStart(2, '0')}_${name}`] = c.toDataURL('image/jpeg', 0.85);
};
const b = g.body;
const dist = (one) => Math.hypot(one.body.x - b.x, one.body.z - b.z);
/** Nothing solid between it and there (the trunks of the woods). */
const open = (one, x, z) => {
  const [ax, az, dx, dz] = [one.body.x, one.body.z, x - one.body.x, z - one.body.z];
  return g.level.trees.every((t) => {
    const k = Math.max(0, Math.min(1, ((t.x - ax) * dx + (t.z - az) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(ax + dx * k - t.x, az + dz * k - t.z) > t.radius + 0.7;
  });
};
const place = (one, far) => {
  // He stands `far` from it, in front of it or as near in front as the trees leave open, still; and it faces him.
  for (const side of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.2, -2.2, Math.PI]) {
    const yaw = one.yaw + side;
    const [x, z] = [one.body.x + Math.sin(yaw) * far, one.body.z + Math.cos(yaw) * far];
    if (!open(one, x, z)) continue;
    Object.assign(b, { x, z, vx: 0, vz: 0 });
    one.yaw = one.heading = yaw;
    return;
  }
};
const fresh = () => {
  g.combat.health = 100;
  shown.length = 0;
};
/** Runs `seconds` of game, calling `each(t)` every frame; notes the acts the animal goes through and the blows. */
const watch = (one, seconds, each = () => {}, pics = []) => {
  const acts = [];
  let lastHealth = g.combat.health;
  const blows = [];
  let downs = 0;
  let wasDown = false;
  let nearest = Infinity;
  for (let t = 0; t < seconds; t += 1 / 30) {
    each(t);
    // Seen from the side of the line between them, far enough back to have both.
    const [mx, mz, dx, dz] = [(b.x + one.body.x) / 2, (b.z + one.body.z) / 2, b.x - one.body.x, b.z - one.body.z];
    const d = Math.hypot(dx, dz) || 1;
    const back = Math.max(4.5, d * 1.1);
    window.view = [mx - (dz / d) * back, 1.8, mz + (dx / d) * back, mx, 0.7, mz];
    go(1 / 30);
    if (acts[acts.length - 1] !== one.act) acts.push(one.act);
    if (g.combat.health < lastHealth - 0.01) blows.push(`${t.toFixed(1)}s -${(lastHealth - g.combat.health).toFixed(0)}`);
    lastHealth = g.combat.health;
    if (g.combat.down && !wasDown) downs++;
    wasDown = g.combat.down;
    nearest = Math.min(nearest, dist(one));
    for (const p of pics) if (Math.abs(t - p.at) < 1 / 60) grab(p.name);
  }
  return { acts: acts.join(' > '), blows, downs, health: +g.combat.health.toFixed(0), nearest: +nearest.toFixed(2), words: [...shown] };
};
const out = {};
go(3); // (the animals load)
const boar = g.boars?.list[0];
const slime = g.slimes?.list[0];
const rabbit = g.rabbits?.list[0];
if (!boar || !slime || !rabbit) return { error: 'an animal is missing', boar: !!boar, slime: !!slime, rabbit: !!rabbit };

// The boar, unprovoked, and he stays.
const settle = (one) => {
  // Let a fight before this one end: far from him, for a while.
  Object.assign(b, { x: one.body.x + 40, z: one.body.z, vx: 0, vz: 0 });
  go(6);
};
settle(boar);
fresh();
place(boar, 5);
out.boar_near = watch(boar, 9, () => {}, [{ at: 2.5, name: 'boar_snort' }, { at: 4.6, name: 'boar_charge' }]);

// The boar warns, and he backs off at a walk.
settle(boar);
fresh();
place(boar, 5.5);
let snorted = -1;
out.boar_backs = watch(boar, 9, (t) => {
  if (snorted < 0 && boar.act === 'snort') snorted = t;
  if (snorted >= 0) {
    const away = Math.atan2(b.x - boar.body.x, b.z - boar.body.z);
    b.x += Math.sin(away) * 1.3 / 30;
    b.z += Math.cos(away) * 1.3 / 30;
  }
});
out.boar_backs.snortedAt = +snorted.toFixed(1);
out.boar_backs.endsAt = +dist(boar).toFixed(1);

// Struck, and he walks off: it should come after him.
settle(boar);
fresh();
place(boar, 1.3);
g.boars.strike(boar, { x: -Math.sin(boar.yaw), y: -Math.cos(boar.yaw) }, 1);
const awayYaw = Math.atan2(b.x - boar.body.x, b.z - boar.body.z);
const far = [];
out.boar_angry = watch(boar, 12, (t) => {
  if (!g.combat.down) {
    b.x += Math.sin(awayYaw) * 1.4 / 30;
    b.z += Math.cos(awayYaw) * 1.4 / 30;
  }
  if (Math.abs(t % 2) < 1 / 60) far.push(+dist(boar).toFixed(1));
}, [{ at: 0.3, name: 'boar_grrr' }]);
out.boar_angry.distanceEvery2s = far;

// Struck, and he rolls as the charge reaches him.
settle(boar);
fresh();
place(boar, 6);
g.boars.strike(boar, { x: -Math.sin(boar.yaw), y: -Math.cos(boar.yaw) }, 1);
let rolled = false;
out.boar_roll = watch(boar, 6, () => {
  if (!rolled && boar.act === 'charge' && boar.pace > 3 && dist(boar) < 2.6) {
    rolled = true;
    // Sideways, across its way.
    const across = boar.yaw + Math.PI / 2;
    hold(`Key${Math.sin(across) > 0 ? 'D' : 'A'}+Space`, 1 / 30);
  }
});
out.boar_roll.rolled = rolled;

// The slime, struck, and he stands his ground.
settle(boar);
fresh();
Object.assign(b, { x: slime.body.x + 1.4, z: slime.body.z, vx: 0, vz: 0 });
g.slimes.strike(slime, { x: -1, y: 0 }, 0.9);
out.slime = watch(slime, 10, () => {}, [{ at: 0.4, name: 'slime_grrr' }, { at: 2.8, name: 'slime_lunge' }]);

// The rabbit, struck.
fresh();
Object.assign(b, { x: rabbit.body.x + 1.2, z: rabbit.body.z, vx: 0, vz: 0 });
g.rabbits.strike(rabbit, { x: -1, y: 0 }, 0.9);
out.rabbit = watch(rabbit, 6);
out.rabbit.endsAt = +dist(rabbit).toFixed(1);

// A faint: little left, and the boar.
settle(boar);
fresh();
g.combat.health = 4; // (it mends a little while the boar comes round)
place(boar, 1.3);
g.boars.strike(boar, { x: -Math.sin(boar.yaw), y: -Math.cos(boar.yaw) }, 1);
let fainted = false;
out.faint = watch(boar, 9, () => {
  if (g.combat.fainted && !fainted) {
    fainted = true;
    grab('faint_blow');
  }
}, [{ at: 6, name: 'faint_cave' }]);
out.faint.fainted = fainted;
out.faint.at = [+b.x.toFixed(1), +b.z.toFixed(1)];
out.faint.stillDown = g.combat.down;
window.view = null;
await sheet('combat_', 4, 0.8);
return out;
