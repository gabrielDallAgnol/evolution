// Does the camera stay out of the rock? In the cave and by the outcrop, the hero is put at several places and the
// camera turned to eight sides at three heights; each time, the line from his head to the camera must cross none of
// the rock that is drawn (the cave's shell, the outcrop's wall), and the camera must not be nearer a wall than its
// near plane. Also how long the camera's five rays of a frame take.
//   npm run play -- "?cave" run=scripts/runs/camera-walls.js          (and "?cave&raytiles", the way it was, to compare)
const T = g.camera.position.constructor;
const drawn = [];
g.level.group.traverse((o) => { if (o.isMesh && (o.name === 'Cave_Shell' || o.name === 'Outcrop_Wall')) drawn.push(o); });
// (The page's own copy of three, wherever this port's server keeps it.)
const Ray = (await import(performance.getEntriesByType('resource').find((r) => /deps\/three\.js/.test(r.name)).name)).Raycaster;
const ray = new Ray();
const here = { x: g.body.x, z: g.body.z };
const places = [['where he wakes', here.x, here.z]];
for (const [dx, dz] of [[1.2, 0], [-1.2, 0], [0, 1.5], [0, -1.5], [1, 3], [-1, 3]]) if (g.level.beyond(here.x + dx, here.z + dz)) places.push([`cave ${dx},${dz}`, here.x + dx, here.z + dz]);
const O = { x: -173.5, z: -27.5 };
places.push(['before the mouth', O.x, O.z + 3], ['by the wall, left', O.x - 6, O.z + 1.6], ['by the wall, right', O.x + 6, O.z + 1.6]);
const rows = [];
let through = 0;
let tried = 0;
let sum = 0;
for (const [name, x, z] of places) {
  g.teleport(x, 0, z);
  go(0.4);
  let worst = 0;
  const dists = [];
  for (const pitch of [0.05, 0.3, 0.7]) {
    for (let k = 0; k < 8; k++) {
      g.setCamera((k * Math.PI) / 4, pitch, 5);
      go(0.5);
      const head = new T(g.body.x, g.body.y + 1.5, g.body.z);
      const cam = g.camera.position.clone();
      const way = cam.clone().sub(head);
      const far = way.length();
      ray.set(head, way.normalize());
      ray.far = far;
      const hit = ray.intersectObjects(drawn, false)[0];
      tried++;
      if (hit) {
        through++;
        worst = Math.max(worst, far - hit.distance);
      }
      dists.push(+far.toFixed(2));
      sum += far;
    }
  }
  rows.push({ place: name, through: worst ? `${(worst * 100).toFixed(0)} cm past the rock` : 'no', nearest: Math.min(...dists), farthest: Math.max(...dists) });
}
// The camera's own question, timed: five rays against its solids, from where he wakes, eight ways.
g.teleport(here.x, 0, here.z);
go(0.3);
const solids = g.level.cameraSolids;
const from = new T(g.body.x, g.body.y + 1.5, g.body.z);
ray.far = 5.3;
ray.firstHitOnly = true;
const t0 = performance.now();
let n = 0;
for (let rep = 0; rep < 400; rep++) for (let k = 0; k < 8; k++) {
  for (let r = 0; r < 5; r++) {
    ray.set(from, new T(Math.sin((k * Math.PI) / 4), 0.2, Math.cos((k * Math.PI) / 4)).normalize());
    ray.intersectObjects(solids, false);
  }
  n++;
}
const us = ((performance.now() - t0) / n) * 1000;
return { way: new URLSearchParams(location.search).has('raytiles') ? 'tiles (as before)' : 'tree of boxes', solids: solids.length, tried, through, sumOfDistances: +sum.toFixed(2), raysOfAFrameMicroseconds: Math.round(us), rows };
