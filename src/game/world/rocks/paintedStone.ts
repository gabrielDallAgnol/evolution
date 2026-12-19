import * as THREE from 'three';

/**
 * A painted stone skin, drawn in code until the Gemini ones exist (docs/rocks.md): beds of stone of uneven height,
 * each broken into blocks by slanted joints, every block in its own warm grey, lighter where it faces up and darker
 * below, a few flat facets and cracks inside, outlined in dark ink with a pale line along its top. It tiles both ways,
 * so it goes on any rock through the skin slot (setRockSkin, laid on from three sides by world position).
 */

/** The skin, made once per seed. */
const made = new Map<number, THREE.CanvasTexture>();

export function paintedStone(seed = 1, size = 1024): THREE.CanvasTexture {
  const known = made.get(seed);
  if (known) return known;
  let s = seed * 7919 + 13;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  // (Darker than first drawn: in the game's light the first tones came out pale, near pink.)
  const tones = ['#776e62', '#6c655a', '#7f7668', '#746a5d', '#857b6c', '#686054', '#8a7f6f'];
  g.fillStyle = '#6e665a';
  g.fillRect(0, 0, size, size);

  // Beds, top to bottom, filling the height exactly (so it tiles), then blocks across each, wrapping round.
  const beds: number[] = [];
  for (let y = 0; y < size; ) {
    // (Fewer, bigger, more uneven than masonry: at first, rows of even blocks read as a built wall.)
    const h = Math.round(size * (0.13 + rand() * 0.14));
    beds.push(Math.min(h, size - y));
    y += h;
  }
  if (beds.length > 1 && beds[beds.length - 1] < size * 0.08) beds[beds.length - 2] += beds.pop()!;

  type Block = Array<[number, number]>;
  const blocks: Array<{ poly: Block; tone: string; top: number; bottom: number; seed: number }> = [];
  let y0 = 0;
  for (const h of beds) {
    const y1 = y0 + h;
    const start = rand() * size;
    for (let x = start; x < start + size; ) {
      const w = size * (0.2 + rand() * 0.32);
      // Slanted joints, and edges broken in the middle, so no block is a box.
      const slant = (rand() - 0.5) * h * 0.9;
      const slant2 = (rand() - 0.5) * h * 0.9;
      const j = (k = 0.02) => (rand() - 0.5) * size * k;
      blocks.push({
        poly: [
          [x + slant / 2 + j(), y0 + j(0.012)],
          [x + w * (0.3 + rand() * 0.4), y0 + j(0.03)],
          [x + w + slant2 / 2 + j(), y0 + j(0.012)],
          [x + w + j(0.03), (y0 + y1) / 2 + j(0.03)],
          [x + w - slant2 / 2 + j(), y1 + j(0.012)],
          [x + w * (0.3 + rand() * 0.4), y1 + j(0.03)],
          [x - slant / 2 + j(), y1 + j(0.012)],
          [x + j(0.03), (y0 + y1) / 2 + j(0.03)],
        ],
        tone: tones[Math.floor(rand() * tones.length)],
        top: y0,
        bottom: y1,
        seed: 1 + Math.floor(rand() * 2147483000),
      });
      x += w;
    }
    y0 = y1;
  }

  const trace = (poly: Block, dx: number, dy: number) => {
    g.beginPath();
    poly.forEach(([x, y], i) => (i ? g.lineTo(x + dx, y + dy) : g.moveTo(x + dx, y + dy)));
    g.closePath();
  };
  const shifts: Array<[number, number]> = [];
  for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) shifts.push([dx, dy]);

  for (const b of blocks) {
    for (const [dx, dy] of shifts) {
      // The block: its tone, lighter at the top where the light falls, darker under.
      trace(b.poly, dx, dy);
      const grad = g.createLinearGradient(0, b.top + dy, 0, b.bottom + dy);
      grad.addColorStop(0, b.tone);
      grad.addColorStop(0.55, b.tone);
      grad.addColorStop(1, '#5e574c');
      g.fillStyle = grad;
      g.fill();
      g.save();
      trace(b.poly, dx, dy);
      g.clip();
      // A flat facet or two, paler, as painted planes of the stone.
      const [cx, cy] = [(b.poly[0][0] + b.poly[4][0]) / 2 + dx, (b.poly[0][1] + b.poly[4][1]) / 2 + dy];
      const span = Math.abs(b.poly[2][0] - b.poly[0][0]);
      const tall = b.bottom - b.top;
      // (Its own luck, the same for each of the nine copies drawn for the tiling: shared, the copies differed and the seams showed.)
      let own = b.seed;
      const r2 = () => (own = (own * 16807) % 2147483647) / 2147483647;
      for (let k = 0; k < 2; k++) {
        g.beginPath();
        const fx = cx + (r2() - 0.6) * span * 0.6;
        const fy = cy + (r2() - 0.7) * tall * 0.5;
        g.moveTo(fx, fy);
        g.lineTo(fx + span * (0.2 + r2() * 0.25), fy - tall * (0.05 + r2() * 0.1));
        g.lineTo(fx + span * (0.25 + r2() * 0.25), fy + tall * (0.15 + r2() * 0.15));
        g.lineTo(fx - span * 0.05, fy + tall * (0.2 + r2() * 0.1));
        g.closePath();
        g.fillStyle = `rgba(200, 190, 172, ${0.07 + r2() * 0.08})`;
        g.fill();
      }
      // A shadow tone along the bottom of the block.
      g.fillStyle = 'rgba(40, 33, 26, 0.18)';
      g.fillRect(cx - span, b.bottom + dy - tall * 0.18, span * 2, tall * 0.18);
      // A crack now and then.
      if (r2() < 0.45) {
        g.beginPath();
        let [px, py] = [cx + (r2() - 0.5) * span * 0.5, b.top + dy + tall * 0.1];
        g.moveTo(px, py);
        for (let k = 0; k < 4; k++) {
          px += (r2() - 0.5) * span * 0.18;
          py += tall * (0.12 + r2() * 0.12);
          g.lineTo(px, py);
        }
        g.strokeStyle = 'rgba(38, 30, 24, 0.75)';
        g.lineWidth = size * 0.0028;
        g.stroke();
      }
      g.restore();
      // Ink round it, and a pale line along its top edge, just inside.
      trace(b.poly, dx, dy);
      g.strokeStyle = '#2b231d';
      g.lineWidth = size * 0.0045;
      g.lineJoin = 'round';
      g.stroke();
      g.beginPath();
      g.moveTo(b.poly[0][0] + dx + 3, b.poly[0][1] + dy + size * 0.006);
      g.lineTo(b.poly[1][0] + dx, b.poly[1][1] + dy + size * 0.006);
      g.lineTo(b.poly[2][0] + dx - 3, b.poly[2][1] + dy + size * 0.006);
      g.strokeStyle = 'rgba(196, 186, 168, 0.35)';
      g.lineWidth = size * 0.003;
      g.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  made.set(seed, tex);
  return tex;
}
