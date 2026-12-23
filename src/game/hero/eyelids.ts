/**
 * The hero's eyelids: he blinks, screws his eyes shut at a blow, and keeps them shut while he lies knocked down.
 *
 * His face is painted on a head with no face bones, so the lids are drawn in the body's own shader (heroLook.ts puts
 * them in): the place of the eyes is known in the bind pose, so a lid moves with the head exactly and needs no picture.
 * - The skin of a lid is the skin painted just under that eye, so it has the outfit's paint, the chosen skin tone, the
 *   light and the wetness of the skin round it.
 * - The lash line comes down from the painted one to the painted lower line. At the end of the way the lower lid meets
 *   it, so that no white is left under it.
 * - Open (0), the shader skips all of it.
 *
 * The lids are only ever passing through half shut: a half-lid that is held shows the trick for longest, so there is no
 * tired or resting face made of them. See docs/face.md.
 */

/** One eye on a body, in metres in the bind pose, as seen from the front. */
interface EyePlace {
  /** The middle of the opening. */
  x: number;
  y: number;
}

interface EyePlaces {
  left: EyePlace;
  right: EyePlace;
  /** Half the opening's width, the painted lash line's height over the middle and the lower line's under it. */
  half: number;
  up: number;
  down: number;
  /** Only what is in front of this (z) can be a lid. */
  front: number;
  /** Where the paint of a place on the face is: u = ux * x + uy * y + u0, and v the same. */
  u: [number, number, number];
  v: [number, number, number];
}

/**
 * Where the eyes are painted, by body. Measured with scripts/runs/eye-places.js, which lays the painted face flat with a
 * millimetre grid over it and fits the last two rows: run it for a new body.
 */
const EYES: Record<string, EyePlaces> = {
  hero_base: {
    left: { x: 0.0425, y: 1.49 },
    right: { x: -0.0445, y: 1.49 },
    half: 0.0205,
    up: 0.0125,
    down: 0.0125,
    front: 0.09,
    u: [-0.45875, -0.01236, 0.1029],
    v: [-0.01075, 0.38133, -0.22026],
  },
};

/** How far the lids are shut, 0 open to 1 shut: the uniform every body shares (there is one hero). */
export const LID = { value: 0 };

const f = (n: number) => n.toFixed(5);

/** The lids' shader for a body: `paint` goes in after the map and before the recolouring, `lash` after it. */
export function lidShader(body: string): { vertexPars: string; vertex: string; pars: string; paint: string; lash: string } {
  const e = EYES[body];
  return {
    vertexPars: 'varying vec3 vLidAt;',
    vertex: 'vLidAt = position;',
    pars: /* glsl */ `
      uniform float uLid;
      varying vec3 vLidAt;`,
    // The paint and the mask of the skin, changed where a lid is; the recolouring then treats it as any skin.
    paint: /* glsl */ `
    float lidLash = 0.0;
    if (uLid > 0.001) {
      float soft = max(fwidth(vLidAt.y), 0.0004);      // (outside the branch below: a derivative needs its neighbours)
      if (vLidAt.z > ${f(e.front)}) {
        float side = vLidAt.x > 0.0 ? 1.0 : -1.0;
        vec2 d = vLidAt.xy - (side > 0.0 ? vec2(${f(e.left.x)}, ${f(e.left.y)}) : vec2(${f(e.right.x)}, ${f(e.right.y)}));
        d.x *= side;                                   // + toward the temple
        float s = d.x / ${f(e.half)};
        float s2 = s * s;
        // The lash line on its way from the painted one to a little over the lower line, bowed up open and down shut.
        float edge = mix(${f(e.up)} - 0.0045 * s2, ${f(-e.down)} + 0.0015 + 0.0060 * s2, uLid);
        // The lower lid comes up to meet it over the last third of the way.
        float below = mix(${f(-e.down)} - 0.0050, edge, smoothstep(0.62, 1.0, uLid));
        float upper = smoothstep(edge - soft, edge + soft, d.y);
        float lower = 1.0 - smoothstep(below - soft, below + soft, d.y);
        float reach = length(vec2(d.x / ${f(e.half + 0.0045)}, d.y / (d.y > 0.0 ? ${f(e.up + 0.0045)} : ${f(e.down + 0.0055)})));
        float over = (1.0 - smoothstep(0.84, 1.0, reach)) * max(upper, lower * smoothstep(0.62, 0.8, uLid));
        // The skin under the eye, folded up over it.
        vec2 from = vec2(clamp(vLidAt.x * side, 0.036, 0.054) * side, ${f(e.left.y - e.down - 0.0115)} - 0.2 * (d.y + ${f(e.down)}));
        vec3 skin = textureLod(map, vec2(dot(vec3(from, 1.0), vec3(${e.u.map(f).join(', ')})), dot(vec3(from, 1.0), vec3(${e.v.map(f).join(', ')}))), 1.5).rgb * diffuse;
        // Rounder than a flat patch: warmer and darker up in the socket and at the corners, as the painted skin is there.
        skin *= mix(vec3(0.96, 0.88, 0.87), vec3(0.80, 0.65, 0.63), clamp(smoothstep(0.0, ${f(e.up + 0.003)}, d.y) * upper + 0.45 * s2 * s2, 0.0, 1.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, skin, over);
        lookMask = mix(lookMask, vec2(uLookOn, 0.0), over);
        // The lashes: thickest in the middle, thinning to the corners, and softer above, as the painted ones are.
        float thick = 0.0016 * (1.0 - 0.6 * s2);
        float above = d.y - edge;
        lidLash = above < 0.0 ? 1.0 - smoothstep(thick - 0.5 * soft, thick + soft, -above) : 1.0 - smoothstep(0.4 * thick, 1.7 * thick + soft, above);
        lidLash *= (1.0 - smoothstep(0.88, 1.08, abs(s))) * smoothstep(0.04, 0.2, uLid);
      }
    }`,
    lash: /* glsl */ `
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.020, 0.010, 0.008), lidLash * 0.92);`,
  };
}

/** Seconds: a blink shuts, stays and opens. Lids fall faster than they lift. */
const BLINK = { shut: 0.06, hold: 0.04, open: 0.12 };
/** At a blow: how far, how fast, how long. */
const WINCE = { far: 0.9, shut: 0.04, hold: 0.3, open: 0.18 };
/** Coming to after a knock-down, the eyes open more slowly than from a blink. */
const COME_TO = 0.35;
/** A blink every 2 to 6 s, and now and then a second one straight after it. */
const EVERY = { least: 2, most: 6, twice: 0.18, again: 0.3 };
/** Looking somewhere else than he did by more than this (radians), he blinks on the way; but not again and again. */
const LOOK = { turn: 0.35, atLeast: 1.8, most: 3.5 };

const smooth = (x: number) => {
  const t = x < 0 ? 0 : x > 1 ? 1 : x;
  return t * t * (3 - 2 * t);
};

/** How far shut a lid is, `t` seconds into a movement that shuts, holds and opens. */
const shutAt = (t: number, m: { shut: number; hold: number; open: number }) =>
  t < m.shut ? smooth(t / m.shut) : 1 - smooth((t - m.shut - m.hold) / m.open);

/** Drives the lids (`LID`). One for the hero; `update` once a frame. */
export class Eyelids {
  private pinned: number | null = null;
  /** Seconds into a blink or a wince; far past its end when there is none. */
  private blink = 9;
  private wince = 9;
  private next = 1.5;
  private sinceBlink = 9;
  private second = false;
  /** This long after a blink before a look may bring one: drawn afresh each time, or a run of looks beats time. */
  private gap = LOOK.atLeast;
  /** The way he looked a frame ago. */
  private look: number | null = null;
  private lastHit = -1;
  private lying = 0;
  private acted = 0;
  /** His own stream of chance: Math.random would change what the checks and everything else draw. */
  private seed = 0x5eed;

  /** Hold the lids here for a picture, whatever he does (0 open to 1 shut); null gives them back to play. */
  pin(shut: number | null): void {
    this.pinned = shut;
    LID.value = shut ?? 0;
  }
  /** How far shut they are now. */
  get shut(): number {
    return LID.value;
  }

  private chance(): number {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  /**
   * `lookYaw`: which way he looks, in the world (radians). `hitTime`: seconds he has been reeling from a blow, -1 when he
   * is not; when it starts again, a second blow has landed. `down`: falling or lying knocked down. `act`: how far shut what he is doing has
   * them (a stretch: docs/acts.md); let go of at once, they open as from a blink.
   */
  update(dt: number, lookYaw: number, hitTime: number, down: boolean, act = 0): void {
    this.blink += dt;
    this.wince += dt;
    this.next -= dt;
    this.sinceBlink += dt;

    if (this.look === null) this.look = lookYaw;
    const off = Math.atan2(Math.sin(lookYaw - this.look), Math.cos(lookYaw - this.look));
    // A look that jumps, in one frame, and then or not at all. (Told from a slow follow of his look, any steady turn of
    // the view had him blink every 1.8 s like a clock, and a look soon after a blink got its own a second late.)
    const turned = Math.abs(off) > LOOK.turn;
    this.look = lookYaw;

    if (this.next <= 0 || (turned && this.sinceBlink > this.gap)) {
      this.gap = LOOK.atLeast + this.chance() * (LOOK.most - LOOK.atLeast);
      this.blink = 0;
      this.sinceBlink = 0;
      this.second = !this.second && this.chance() < EVERY.twice; // (never three in a row)
      this.next = this.second ? EVERY.again : EVERY.least + this.chance() * (EVERY.most - EVERY.least);
    }

    if (hitTime >= 0 && (this.lastHit < 0 || hitTime < this.lastHit)) {
      // (A second blow goes on from where the lids are: begun again from open, his eyes flashed open for a frame.)
      const shut = shutAt(this.wince, WINCE);
      this.wince = shut <= 0 ? 0 : WINCE.shut * (0.5 - Math.sin(Math.asin(1 - 2 * Math.min(1, shut)) / 3));
    }
    this.lastHit = hitTime;
    this.lying = down ? Math.min(1, this.lying + dt / WINCE.shut) : Math.max(0, this.lying - dt / COME_TO);

    this.acted = Math.max(act, this.acted - dt / BLINK.open);

    LID.value = this.pinned ?? Math.max(smooth(this.acted), shutAt(this.blink, BLINK), WINCE.far * shutAt(this.wince, WINCE), smooth(this.lying));
  }
}

/** The hero's lids. */
export const eyelids = new Eyelids();
