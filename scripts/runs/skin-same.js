// Him standing, walking and running in the real game, close, from in front and from his side: taken before and after a
// change to his skin that must not show in them, and set side by side by `node scripts/compare-shots.mjs before_ after_`.
//   npm run play -- "?fair&blind&tag=before" at=-120,10 run=scripts/runs/skin-same.js size=480x480
const tag = new URLSearchParams(location.search).get('tag') ?? 'after';
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }));
const take = async (name) => {
  const { x, y, z } = g.heroModel.position, yaw = g.controller.yaw;
  for (const [side, a] of [['front', 0.5], ['side', Math.PI / 2], ['back', Math.PI - 0.5]]) {
    window.view = [x + Math.sin(yaw + a) * 2.3, y + 1.2, z + Math.cos(yaw + a) * 2.3, x, y + 0.85, z];
    await shot(`${tag}_${name}_${side}`);
  }
};
go(1);
await take('standing');
key('KeyW', true);
go(1.2);
await take('walking');
key('ShiftLeft', true);
go(1);
await take('running');
key('ShiftLeft', false);
key('KeyW', false);
