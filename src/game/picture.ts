/**
 * The picture, after the world is drawn: soft shadow in creases and under things, a little bloom, and a colour grade
 * that goes with the hour (docs/tooling-and-look-plan.md, prompt 8). A feature that draws the frame in place of the
 * plain `renderer.render` (`Feature.draw`, features.ts).
 *
 * **How it sits with what was there.** The world is drawn into a buffer exactly as it was drawn to the screen: the
 * same tone mapping (ACES, daylight.ts) on the same materials, the flames and rain that skip it still skipping it, the
 * ink outlines (which are meshes) as they were, and the same smoothing of edges. three only develops a picture that
 * way when it draws to the screen or to a headset's buffer, so the buffer says it is a headset's (`isXRRenderTarget`:
 * three's WebGLPrograms.js and WebGLRenderer.js read nothing else from it). With `?post=0`, or every part turned off,
 * the picture is the one from before, to the pixel. What comes after works on the developed picture:
 *
 *   1. the world, into `seen` (colour and depth);
 *   2. full quality: shade where things meet and in creases, from the depth (n8ao, at half size);
 *   3. full quality: bloom of what is brightest (three's own pass);
 *   4. the grade, to the screen: one pass. Light quality goes from 1 straight to 4.
 *
 * The grade is arithmetic in the last pass and not a lookup table read from a file: a tint for the dark and one for
 * the light, contrast, how much colour, and dark corners, each set for night, dawn, day and dusk and blended by the
 * hour. Three strengths, `?grade=plain`, `warm` or `storybook`. The impact words and every HTML screen are drawn by
 * the page over the game's canvas, so nothing here touches them.
 *
 * From a script: `__GAME__.features.picture.set({ grade: 'warm', shade: false, bloom: false })`, `.state`.
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { N8AOPass } from 'n8ao';
import type { FeatureDef } from './features';
import { LIGHT } from './quality';

/** One look, at one time of day. Tints are in the developed picture's own numbers (0 to 1). */
interface Look {
  /** Added to the dark parts. */
  dark: [number, number, number];
  /** The light parts are multiplied by it. */
  light: [number, number, number];
  /** 1 leaves the colour as it is. */
  colour: number;
  /** 0 leaves the contrast as it is. */
  contrast: number;
  /** How much darker the corners are. */
  corners: number;
}
type Hours = { night: Look; dawn: Look; day: Look; dusk: Look };
export type GradeName = 'plain' | 'warm' | 'storybook';

const NONE: Look = { dark: [0, 0, 0], light: [1, 1, 1], colour: 1, contrast: 0, corners: 0 };
/** The three strengths the owner chooses between (the contact sheet: scripts/runs/grade-sheet.js). */
export const GRADES: Record<GradeName, { hours: Hours; bloom: number }> = {
  // Hardly a grade: a touch of contrast and colour, the same all day.
  plain: {
    bloom: 0.14,
    hours: {
      night: { ...NONE, contrast: 0.06, corners: 0.06 },
      dawn: { ...NONE, colour: 1.03, contrast: 0.08, corners: 0.06 },
      day: { ...NONE, colour: 1.03, contrast: 0.08, corners: 0.06 },
      dusk: { ...NONE, colour: 1.03, contrast: 0.08, corners: 0.06 },
    },
  },
  // Warm light and cool shade, more so at the ends of the day; a cool night.
  warm: {
    bloom: 0.2,
    hours: {
      night: { dark: [0.0, 0.008, 0.03], light: [0.95, 1.0, 1.07], colour: 0.94, contrast: 0.1, corners: 0.14 },
      dawn: { dark: [0.012, 0.008, 0.03], light: [1.06, 1.0, 0.93], colour: 1.06, contrast: 0.12, corners: 0.12 },
      day: { dark: [0.0, 0.006, 0.02], light: [1.03, 1.01, 0.96], colour: 1.08, contrast: 0.14, corners: 0.1 },
      dusk: { dark: [0.02, 0.0, 0.035], light: [1.08, 0.985, 0.89], colour: 1.1, contrast: 0.14, corners: 0.14 },
    },
  },
  // A painted book: full colour, lifted violet shade, golden light, darker corners, more bloom.
  storybook: {
    bloom: 0.24,
    hours: {
      night: { dark: [0.0, 0.015, 0.055], light: [0.9, 0.98, 1.12], colour: 0.98, contrast: 0.16, corners: 0.24 },
      dawn: { dark: [0.03, 0.015, 0.05], light: [1.09, 1.0, 0.9], colour: 1.14, contrast: 0.2, corners: 0.2 },
      day: { dark: [0.01, 0.018, 0.045], light: [1.05, 1.02, 0.93], colour: 1.18, contrast: 0.24, corners: 0.18 },
      dusk: { dark: [0.04, 0.0, 0.06], light: [1.13, 0.97, 0.82], colour: 1.2, contrast: 0.24, corners: 0.22 },
    },
  },
};

/** Which looks an hour lies between, and how far along: night until 5, dawn at 6.5, day from 9.5 to 15.5, dusk at 18.5, night from 21. */
const KEYS: Array<[number, keyof Hours]> = [[0, 'night'], [5, 'night'], [6.5, 'dawn'], [9.5, 'day'], [15.5, 'day'], [18.5, 'dusk'], [21, 'night'], [24, 'night']];
export function lookAt(hours: Hours, hour: number): Look {
  const h = ((hour % 24) + 24) % 24;
  let i = 0;
  while (i < KEYS.length - 2 && h >= KEYS[i + 1][0]) i++;
  const [from, a] = KEYS[i];
  const [to, b] = KEYS[i + 1];
  const t = (h - from) / (to - from);
  const mix = (x: number, y: number) => x + (y - x) * t;
  const [A, B] = [hours[a], hours[b]];
  return {
    dark: [mix(A.dark[0], B.dark[0]), mix(A.dark[1], B.dark[1]), mix(A.dark[2], B.dark[2])],
    light: [mix(A.light[0], B.light[0]), mix(A.light[1], B.light[1]), mix(A.light[2], B.light[2])],
    colour: mix(A.colour, B.colour),
    contrast: mix(A.contrast, B.contrast),
    corners: mix(A.corners, B.corners),
  };
}

const gradeMaterial = () =>
  new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      seen: { value: null as THREE.Texture | null },
      dark: { value: new THREE.Vector3() },
      light: { value: new THREE.Vector3(1, 1, 1) },
      colour: { value: 1 },
      contrast: { value: 0 },
      corners: { value: 0 },
      /** One point of the picture, in its own measure; and whether edges are smoothed here (FXAA). */
      texel: { value: new THREE.Vector2() },
      smoothEdges: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    // (The picture comes developed, and leaves as it came but for the grade: nothing of three's is added to it.)
    fragmentShader: /* glsl */ `
      uniform sampler2D seen;
      uniform vec3 dark;
      uniform vec3 light;
      uniform float colour;
      uniform float contrast;
      uniform float corners;
      varying vec2 vUv;
      const vec3 WEIGHT = vec3(0.2126, 0.7152, 0.0722);
      uniform vec2 texel;
      uniform float smoothEdges;
      // Edges smoothed from the finished picture (FXAA, after Timothy Lottes; the short form in wide use): where the
      // brightness steps, the point is blended along the edge. It costs five readings here against a whole second
      // drawing of the picture to bring four samples a point down to one.
      vec3 smoothed(vec2 uv) {
        vec3 nw = texture2D(seen, uv + vec2(-1.0, -1.0) * texel).rgb;
        vec3 ne = texture2D(seen, uv + vec2(1.0, -1.0) * texel).rgb;
        vec3 sw = texture2D(seen, uv + vec2(-1.0, 1.0) * texel).rgb;
        vec3 se = texture2D(seen, uv + vec2(1.0, 1.0) * texel).rgb;
        vec3 m = texture2D(seen, uv).rgb;
        float lnw = dot(nw, WEIGHT), lne = dot(ne, WEIGHT), lsw = dot(sw, WEIGHT), lse = dot(se, WEIGHT), lm = dot(m, WEIGHT);
        float lo = min(lm, min(min(lnw, lne), min(lsw, lse)));
        float hi = max(lm, max(max(lnw, lne), max(lsw, lse)));
        vec2 dir = vec2(-((lnw + lne) - (lsw + lse)), (lnw + lsw) - (lne + lse));
        float reduce = max((lnw + lne + lsw + lse) * 0.03125, 0.0078125);
        dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + reduce), -8.0, 8.0) * texel;
        vec3 a = 0.5 * (texture2D(seen, uv + dir * (1.0 / 3.0 - 0.5)).rgb + texture2D(seen, uv + dir * (2.0 / 3.0 - 0.5)).rgb);
        vec3 b = a * 0.5 + 0.25 * (texture2D(seen, uv - dir * 0.5).rgb + texture2D(seen, uv + dir * 0.5).rgb);
        float lb = dot(b, WEIGHT);
        return lb < lo || lb > hi ? a : b;
      }
      void main() {
        vec3 c = smoothEdges > 0.5 ? smoothed(vUv) : texture2D(seen, vUv).rgb;
        float l = dot(c, WEIGHT);
        // (The dark is tinted where there is something to see in it: black stays black, or a night is a violet haze.)
        c += dark * smoothstep(0.015, 0.16, l) * (1.0 - smoothstep(0.2, 0.55, l));
        c *= mix(vec3(1.0), light, smoothstep(0.35, 1.0, l));
        c = clamp(c, 0.0, 1.0);
        c = mix(c, c * c * (3.0 - 2.0 * c), contrast);
        c = mix(vec3(dot(c, WEIGHT)), c, colour);
        vec2 off = (vUv - 0.5) * vec2(1.25, 1.0);
        c *= 1.0 - corners * smoothstep(0.35, 0.85, length(off));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });

/**
 * Edges are smoothed in the last pass (FXAA), and neither the canvas (game.ts) nor the buffer keeps four samples a
 * point: since 20 December 2026, because bringing those samples down was most of what any pass over the picture cost,
 * and without them a frame with the grade is cheaper than a frame was without. `?smooth=msaa` smooths as before (and
 * then the passes run only when `?grade=` asks); `?post=0` is the game as it was, with none of this.
 */
const asks = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
export const FXAA = asks.get('post') !== '0' && asks.get('smooth') !== 'msaa';

export const pictureFeature: FeatureDef = {
  name: 'picture',
  // In the checks and labs too, where it only smooths the edges: nothing there is shaded, bloomed or graded.
  when: (world) => (FXAA || world.modes.has('grade')) && world.modes.get('post') !== '0',
  create: ({ renderer, scene, camera, daytime, modes, alone }) => {
    const asked = modes.get('grade');
    const state = {
      grade: (alone ? 'none' : asked === 'none' || (asked && asked in GRADES) ? asked : 'storybook') as GradeName | 'none',
      /** Shade in creases and bloom: full quality only, unless asked for. */
      shade: !LIGHT && !alone && modes.get('shade') !== '0',
      bloom: !LIGHT && !alone && modes.get('bloom') !== '0',
      /** Draw straight to the screen, as with `?post=0`: to set the two side by side in one run. */
      off: false,
      /** With `?smooth=fxaa`: smooth the edges in the last pass (false shows them raw, to compare). */
      smooth: true,
    };
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    // The world as the screen would have had it: developed, in the screen's own numbers, edges smoothed.
    const seen = new THREE.WebGLRenderTarget(size.x, size.y, { samples: FXAA || modes.get('ms') === '0' ? 0 : 4, type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace });
    // (Said outright: for a headset's buffer three makes the smoothed half plain and the half it is resolved into sRGB, and the two must be the same.)
    seen.texture.internalFormat = 'RGBA8';
    (seen as THREE.WebGLRenderTarget & { isXRRenderTarget: boolean }).isXRRenderTarget = true;
    /** The depth as a picture, which only the shade reads: bringing it down from the smoothed buffer each frame is not free. */
    const wantDepth = () => {
      if (seen.depthTexture) return;
      seen.depthTexture = new THREE.DepthTexture(size.x, size.y, THREE.UnsignedIntType);
      seen.depthTexture.format = THREE.DepthFormat;
      seen.dispose(); // (made again, with it, when next drawn into)
    };
    const shaded = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.UnsignedByteType, depthBuffer: false });

    // Made only when first wanted: light quality never pays for them.
    let shade: InstanceType<typeof N8AOPass> | null = null;
    let bloom: UnrealBloomPass | null = null;
    const makeShade = () => {
      const pass = new N8AOPass(scene, camera, size.x, size.y);
      pass.autoDetectTransparency = false;
      Object.assign(pass.configuration, {
        // (We draw the world ourselves, developed; the pass only shades it and hands it on as it came.)
        autoRenderBeauty: false,
        gammaCorrection: false,
        transparencyAware: false,
        halfRes: true,
        aoRadius: 0.55,
        distanceFalloff: 0.8,
        intensity: 1.6,
        aoSamples: 8,
        denoiseSamples: 4,
        denoiseRadius: 10,
        denoiseIterations: 1,
        color: new THREE.Color(0x1a1420),
      });
      pass.beautyRenderTarget.dispose();
      pass.beautyRenderTarget = seen;
      pass.renderToScreen = false;
      return pass;
    };
    const makeBloom = () => new UnrealBloomPass(new THREE.Vector2(size.x / 4, size.y / 4), 0.2, 0.5, 0.9);

    const grade = new FullScreenQuad(gradeMaterial());
    const u = (grade.material as THREE.ShaderMaterial).uniforms;
    const now = new THREE.Vector2();
    let copy: THREE.FramebufferTexture | null = null;

    const draw = () => {
      if (state.off) {
        renderer.setRenderTarget(null);
        renderer.render(scene, camera);
        return;
      }
      renderer.getDrawingBufferSize(now);
      if (now.x !== size.x || now.y !== size.y) {
        size.copy(now);
        seen.setSize(size.x, size.y);
        shaded.setSize(size.x, size.y);
        shade?.setSize(size.x, size.y);
        bloom?.setSize(size.x / 4, size.y / 4);
      }
      const look = state.grade === 'none' ? NONE : lookAt(GRADES[state.grade].hours, daytime.hour);
      if (!FXAA && !state.shade && !(state.bloom && state.grade !== 'none')) {
        // The grade alone (light quality): the world goes to the screen as it always did, the finished picture is
        // copied once, and the grade is drawn over it. A buffer of our own with smoothed edges costs four times as much.
        renderer.setRenderTarget(null);
        renderer.render(scene, camera);
        if (state.grade === 'none') return;
        if (!copy || copy.image.width !== size.x || copy.image.height !== size.y) {
          copy?.dispose();
          copy = new THREE.FramebufferTexture(size.x, size.y);
          copy.minFilter = copy.magFilter = THREE.NearestFilter;
        }
        renderer.copyFramebufferToTexture(copy);
        u.seen.value = copy;
        u.smoothEdges.value = 0;
        setLook(look);
        grade.render(renderer);
        return;
      }
      if (state.shade) wantDepth();
      renderer.setRenderTarget(seen);
      renderer.render(scene, camera);
      let from: THREE.WebGLRenderTarget = seen;
      if (state.shade) {
        shade ??= makeShade();
        shade.render(renderer, shaded, null as unknown as THREE.WebGLRenderTarget, 0, false);
        from = shaded;
      }
      if (state.bloom && state.grade !== 'none') {
        bloom ??= makeBloom();
        bloom.strength = GRADES[state.grade].bloom;
        // (It adds its glow onto what it reads. The world's own buffer is not one to add to: it is copied first by the shade, or here.)
        if (from === seen) {
          u.seen.value = seen.texture;
          u.smoothEdges.value = 0;
          setLook(NONE);
          renderer.setRenderTarget(shaded);
          grade.render(renderer);
          from = shaded;
        }
        bloom.render(renderer, null as unknown as THREE.WebGLRenderTarget, from, 0, false);
      }
      u.seen.value = from.texture;
      u.texel.value.set(1 / size.x, 1 / size.y);
      u.smoothEdges.value = FXAA && state.smooth ? 1 : 0;
      setLook(look);
      renderer.setRenderTarget(null);
      grade.render(renderer);
    };
    const setLook = (look: Look) => {
      u.dark.value.fromArray(look.dark);
      u.light.value.fromArray(look.light);
      u.colour.value = look.colour;
      u.contrast.value = look.contrast;
      u.corners.value = look.corners;
    };

    return {
      draw,
      api: {
        state,
        /** Change the grade or turn a part on or off, at once: `set({ grade: 'warm', shade: false })`. `grade: 'none'` leaves the picture as drawn. */
        set(to: Partial<typeof state>) {
          Object.assign(state, to);
          return { ...state };
        },
        grades: Object.keys(GRADES),
      },
    };
  },
};
