// Key points of the body found on the owner's gait drawings (docs/gait-reference.md, "fitted to the drawings"):
// npm run play -- "?stage" run=scripts/runs/drawing-points.js
// MediaPipe's pose landmarker (Apache 2.0; the model in evolution-3d/models/pose_landmarker_heavy.task, from
// storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/latest/) is run on each of the
// 18 figures of public/assets/reference/hero_clean/gait/<move>_sheet.jpg (3 rows: side, front, back; 6 moments each).
// Writes the points, in each figure's own cell's pixels, to public/assets/reference/hero_clean/gait/<move>_points.json,
// and draws them over the drawing in scratch/gait/points_<move>.png to be looked at.
const { FilesetResolver, PoseLandmarker } = await import('/node_modules/@mediapipe/tasks-vision/vision_bundle.mjs');
const files = await FilesetResolver.forVisionTasks('/node_modules/@mediapipe/tasks-vision/wasm');
const finder = await PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: '/evolution-3d/models/pose_landmarker_heavy.task', delegate: 'CPU' }, runningMode: 'IMAGE', numPoses: 1, minPoseDetectionConfidence: 0.2, minPosePresenceConfidence: 0.2 });
// MediaPipe's 33 points, by the names used here.
const NAMES = ['nose', 'eyeInL', 'eyeL', 'eyeOutL', 'eyeInR', 'eyeR', 'eyeOutR', 'earL', 'earR', 'mouthL', 'mouthR', 'shoulderL', 'shoulderR', 'elbowL', 'elbowR', 'wristL', 'wristR', 'pinkyL', 'pinkyR', 'indexL', 'indexR', 'thumbL', 'thumbR', 'hipL', 'hipR', 'kneeL', 'kneeR', 'ankleL', 'ankleR', 'heelL', 'heelR', 'toeL', 'toeR'];
const BONES = [['shoulderL', 'elbowL'], ['elbowL', 'wristL'], ['shoulderR', 'elbowR'], ['elbowR', 'wristR'], ['shoulderL', 'shoulderR'], ['hipL', 'hipR'], ['shoulderL', 'hipL'], ['shoulderR', 'hipR'], ['hipL', 'kneeL'], ['kneeL', 'ankleL'], ['ankleL', 'toeL'], ['hipR', 'kneeR'], ['kneeR', 'ankleR'], ['ankleR', 'toeR'], ['earL', 'earR']];
const q = new URLSearchParams(location.search);
const report = {};
for (const name of (q.get('moves') ?? 'walk,run').split(',')) {
  const img = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = `/assets/reference/hero_clean/gait/${name}_sheet.jpg`; });
  const [cw, ch] = [img.width / 6, img.height / 3];
  const over = document.createElement('canvas');
  [over.width, over.height] = [img.width, img.height];
  const og = over.getContext('2d');
  og.drawImage(img, 0, 0);
  const rows = ['side', 'front', 'back'];
  const out = { cell: [cw, ch], rows, figures: {} };
  const found = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 6; c++) {
      // The figure on a white margin, made twice as large: the finder wants room round a person.
      const pad = 0.35;
      const cell = document.createElement('canvas');
      [cell.width, cell.height] = [Math.round(cw * (1 + 2 * pad) * 2), Math.round(ch * (1 + 2 * pad) * 2)];
      const g = cell.getContext('2d');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, cell.width, cell.height);
      g.drawImage(img, c * cw, r * ch, cw, ch, cw * pad * 2, ch * pad * 2, cw * 2, ch * 2);
      const res = finder.detect(cell);
      const lm = res.landmarks?.[0];
      const key = `${rows[r]}${c + 1}`;
      if (!lm) { found.push(`${key}: none`); continue; }
      const pts = {};
      lm.forEach((p, i) => {
        pts[NAMES[i]] = [+(p.x * cell.width / 2 - cw * pad).toFixed(1), +(p.y * cell.height / 2 - ch * pad).toFixed(1), +(p.visibility ?? 0).toFixed(2)];
      });
      out.figures[key] = { points: pts, world: Object.fromEntries(res.worldLandmarks[0].map((p, i) => [NAMES[i], [+p.x.toFixed(3), +p.y.toFixed(3), +p.z.toFixed(3)]])) };
      found.push(`${key}: ${lm.filter((p) => (p.visibility ?? 0) > 0.5).length}/33 seen`);
      // Drawn over the drawing: left side green, right side magenta.
      const at = (n) => [c * cw + pts[n][0], r * ch + pts[n][1]];
      og.lineWidth = 2.5;
      for (const [a, b] of BONES) {
        og.strokeStyle = a.endsWith('L') && b.endsWith('L') ? '#0a0' : a.endsWith('R') && b.endsWith('R') ? '#d0d' : '#06f';
        og.beginPath(); og.moveTo(...at(a)); og.lineTo(...at(b)); og.stroke();
      }
      for (const n of NAMES.slice(11)) { og.fillStyle = n.endsWith('L') ? '#0a0' : '#d0d'; og.beginPath(); og.arc(...at(n), 3.5, 0, 7); og.fill(); }
    }
  }
  saves[`public/assets/reference/hero_clean/gait/${name}_points.json`] = JSON.stringify(out);
  saves[`scratch/gait/points_${name}.png`] = over.toDataURL('image/png');
  report[name] = found.join(', ');
}
return report;
