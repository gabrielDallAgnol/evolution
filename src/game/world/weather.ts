import * as THREE from 'three';
import { WATER_LIGHT_PARS, waterUniforms } from '../../engine3d/waterLight';
import { WATER_Y } from './land';
import { SKY_PARS, skyUniforms } from './skyLight';
import { sheetUniforms } from './water';

/**
 * Fair weather and rain. One number, how hard it rains, drives all of it: the sky closes, the light
 * goes soft and cool, haze comes in, streaks fall, drops jump where they land, the ground darkens
 * and then puddles fill. It dries more slowly than it got wet, so the woods still shine after a shower.
 */

export interface Weather {
  /** How hard it rains, 0..1. */
  readonly rain: number;
  /** How wet the ground is, 0..1. */
  readonly wet: number;
  /** What leaves and eaves still hold and drip, 0..1. */
  readonly held: number;
  /** Whether the hero is under a roof. */
  inside: boolean;
  /** Bring on this much rain, or 0 for fair weather. `now` without waiting for the clouds. Afterwards showers no longer come by themselves. */
  set: (rain: number, now?: boolean) => void;
  update: (dt: number, camera: THREE.Camera, focus: THREE.Vector3) => void;
  /** Not seen in the water's mirror, which has a sky of its own. */
  hideInMirror: THREE.Object3D[];
}

const DROPS = 6000;
const SPLASHES = 1100;
const ROOM = { wide: 22, tall: 13 };

/** Seconds of fair weather before the first shower, between showers, and of a shower: from and to. */
const FIRST = [200, 320];
const BETWEEN = [380, 700];
const SHOWER = [110, 200];
const within = ([a, b]: number[]) => a + Math.random() * (b - a);

const FAIR = { low: new THREE.Color(0x8a93a6), high: new THREE.Color(0x5f7fb0), cloud: new THREE.Color(0xe9e6e0) };
const WET = { low: new THREE.Color(0x6d7881), high: new THREE.Color(0x5f6b77), cloud: new THREE.Color(0x8a959d) };

function dome(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(600, 32, 20),
    new THREE.ShaderMaterial({
      name: 'Sky',
      uniforms: { ...skyUniforms },
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vDir;\n${SKY_PARS}\nvoid main() { gl_FragColor = linearToOutputTexel(vec4(skyAt(normalize(vDir)), 1.0)); }`,
      side: THREE.BackSide,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    })
  );
  mesh.name = 'Sky';
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}

/** Many copies of one little sheet, each with three numbers of its own. */
function copies(count: number): THREE.InstancedBufferGeometry {
  const geometry = new THREE.InstancedBufferGeometry();
  const sheet = new THREE.PlaneGeometry(1, 1);
  geometry.index = sheet.index;
  geometry.setAttribute('position', sheet.getAttribute('position'));
  geometry.setAttribute('uv', sheet.getAttribute('uv'));
  const own = new Float32Array(count * 4);
  for (let i = 0; i < own.length; i++) own[i] = Math.random();
  geometry.setAttribute('aOwn', new THREE.InstancedBufferAttribute(own, 4));
  return geometry;
}

/**
 * The share of the drops that fall at a point, in the shaders' terms. Under the open sky, as hard as it rains.
 * Under leaves, some of it, and for a while afterwards what the leaves have held. Under an edge, what runs off it. Under a roof, none.
 */
const FALLS = /* glsl */ `
uniform float uRain;
uniform float uHeld;
uniform float uInside;
float falls(vec3 at, vec2 over) {
  if (over.x > at.y + 0.04) return 0.0;
  float share = over.y > at.y ? uRain * 0.45 + uHeld * 0.3 * (1.0 - uRain) : uRain;
  float edge = max(max(coverAt(at.xz + vec2(0.12, 0.0)).x, coverAt(at.xz - vec2(0.12, 0.0)).x), max(coverAt(at.xz + vec2(0.0, 0.12)).x, coverAt(at.xz - vec2(0.0, 0.12)).x));
  // (An edge at a roof's height. Branches end everywhere, and are what the leaves are for.)
  return edge > at.y + 0.3 && edge < 4.0 && over.y < at.y ? max(share, uHeld * 0.8) : share;
}
`;

export function createWeather(scene: THREE.Scene, sun: THREE.DirectionalLight, events: { touch: (x: number, z: number) => void }, start: 'changing' | 'rain' | 'fair'): Weather {
  const ambient = scene.children.find((o): o is THREE.HemisphereLight => (o as THREE.HemisphereLight).isHemisphereLight)!;
  const fair = { sun: sun.intensity, sunColor: sun.color.clone(), ambient: ambient.intensity, sky: ambient.color.clone() };
  const fog = scene.fog as THREE.Fog;
  const sky = dome();
  scene.add(sky);

  const uniforms = { ...waterUniforms, uRain: sheetUniforms.uRain, uFocus: { value: new THREE.Vector3() }, uClock: { value: 0 }, uHeld: { value: 0 }, uInside: { value: 0 }, uLight: { value: new THREE.Color(0xc6d2dc) } };

  const streaks = new THREE.Mesh(
    copies(DROPS),
    new THREE.ShaderMaterial({
      name: 'Rain',
      uniforms,
      vertexShader: /* glsl */ `
        attribute vec4 aOwn;
        uniform float uClock;
        uniform vec3 uFocus;
        varying vec2 vUv;
        varying float vSeen;
        ${WATER_LIGHT_PARS}${FALLS}
        void main() {
          vUv = uv;
          const vec3 room = vec3(${ROOM.wide.toFixed(1)}, ${ROOM.tall.toFixed(1)}, ${ROOM.wide.toFixed(1)});
          float speed = 9.5 + 3.5 * aOwn.w;
          // It falls a little aslant, and the wind has its gusts.
          vec3 fall = normalize(vec3(0.11 + 0.05 * sin(uClock * 0.7), -1.0, 0.06 + 0.04 * sin(uClock * 0.43)));
          vec3 at = aOwn.xyz * room + fall * speed * uClock;
          // The same rain stands still in the world while the view moves through it.
          vec3 corner = cameraPosition - vec3(room.x * 0.5, 0.0, room.z * 0.5);
          corner.y = max(cameraPosition.y - room.y * 0.45, -0.1);
          at = corner + mod(at - corner, room);
          float far = distance(at, cameraPosition);
          vec3 side = normalize(cross(fall, at - cameraPosition));
          float wide = 0.0032 + 0.0011 * far;
          vec3 spot = at + side * position.x * wide + fall * position.y * (0.34 + 0.3 * aOwn.w);
          vec2 over = coverAt(at.xz);
          // From indoors, where the roof is drawn cut away, the rain on it is not drawn either.
          bool dry = aOwn.w > falls(at, over) || (uInside > 0.5 && over.x > uFocus.y && over.x < 4.0);
          vSeen = dry ? 0.0 : smoothstep(0.6, 2.2, far) * (1.0 - smoothstep(8.0, 11.0, far));
          gl_Position = dry ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(spot, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uLight;
        varying vec2 vUv;
        varying float vSeen;
        void main() {
          float a = (1.0 - abs(vUv.x * 2.0 - 1.0)) * smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.5, vUv.y);
          gl_FragColor = linearToOutputTexel(vec4(uLight, a * vSeen * 0.46));
        }`,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true, // (see fx3d.ts: two passes mark it changed twice a frame)
      toneMapped: false,
    })
  );

  /** Where drops land: a crown of droplets that jumps up and falls back. */
  const splashes = new THREE.Mesh(
    copies(SPLASHES),
    new THREE.ShaderMaterial({
      name: 'Splashes',
      uniforms,
      vertexShader: /* glsl */ `
        attribute vec4 aOwn;
        uniform float uClock;
        uniform vec3 uFocus;
        varying vec2 vUv;
        varying float vAge;
        varying float vOwn;
        ${WATER_LIGHT_PARS}${FALLS}
        float chance(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main() {
          vUv = uv;
          float clock = uClock * (2.4 + aOwn.w) + aOwn.z * 10.0;
          vAge = fract(clock);
          float turn = floor(clock);
          vOwn = chance(vec2(turn, aOwn.x));
          // A new place each time, in a square that keeps to the world as the hero walks.
          const float wide = 17.0;
          vec2 spot = vec2(chance(aOwn.xy + turn * 0.137), chance(aOwn.yz + turn * 0.213)) * wide;
          vec2 corner = uFocus.xz - wide * 0.5;
          vec3 at = vec3(0.0);
          at.xz = corner + mod(spot - corner, wide);
          vec4 lie = landAt(at.xz);
          at.y = lie.r < 0.0 ? ${WATER_Y.toFixed(2)} : lie.g;
          // On whatever it meets first: the ground, or a roof, a log, a stone.
          vec2 over = coverAt(at.xz);
          at.y = max(at.y, over.x);
          float size = (0.05 + 0.06 * vOwn) * (lie.r < 0.0 ? 1.25 : 1.0);
          vec3 side = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
          vec3 here = at + side * position.x * size * 1.5 + vec3(0.0, (position.y + 0.5) * size + 0.006, 0.0);
          bool none = chance(vec2(aOwn.y, turn)) > falls(at + vec3(0.0, 0.02, 0.0), over) || over.x > 4.0 || (uInside > 0.5 && over.x > uFocus.y);
          gl_Position = none ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(here, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uLight;
        varying vec2 vUv;
        varying float vAge;
        varying float vOwn;
        void main() {
          vec2 p = vec2((vUv.x - 0.5) * 3.0, vUv.y * 2.0);
          float a = 0.0;
          for (int i = 0; i < 5; i++) {
            float k = float(i) - 2.0;
            float out_ = k * 0.55 + (vOwn - 0.5) * 0.3;
            float up = 3.3 - abs(k) * 0.55 + 0.6 * sin(float(i) * 4.1 + vOwn * 20.0);
            vec2 drop = vec2(out_ * (0.25 + vAge), up * vAge * 1.4 - 4.4 * vAge * vAge);
            a = max(a, 1.0 - smoothstep(0.07, 0.17, length(p - drop)));
          }
          a = max(a, 0.6 * (1.0 - smoothstep(0.03, 0.12, abs(p.y - 0.05))) * step(abs(p.x), vAge * 1.4) * (1.0 - vAge));
          gl_FragColor = linearToOutputTexel(vec4(uLight, a * (1.0 - vAge * vAge) * 0.62));
        }`,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    })
  );
  for (const mesh of [streaks, splashes]) {
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    mesh.visible = false;
    scene.add(mesh);
  }

  let rain = 0;
  let wanted = start === 'rain' ? 1 : 0;
  let wet = 0;
  let puddles = 0;
  /** What the leaves and the eaves have still to let go of. */
  let held = 0;
  let clouds = 0;
  let left = start === 'changing' ? within(FIRST) : Infinity;
  let owed = 0;
  const _c = new THREE.Color();

  const show = () => {
    skyUniforms.uOvercast.value = 0.25 + 0.75 * clouds;
    skyUniforms.uSkyLow.value.lerpColors(FAIR.low, WET.low, clouds);
    skyUniforms.uSkyHigh.value.lerpColors(FAIR.high, WET.high, clouds);
    skyUniforms.uCloud.value.lerpColors(FAIR.cloud, WET.cloud, clouds);
    fog.color.copy(skyUniforms.uSkyLow.value);
    fog.near = THREE.MathUtils.lerp(60, 9, clouds);
    fog.far = THREE.MathUtils.lerp(520, 120, clouds);
    sun.intensity = fair.sun * (1 - 0.68 * clouds);
    sun.color.lerpColors(fair.sunColor, _c.set(0xd6e0ea), clouds);
    ambient.intensity = fair.ambient * (1 + 0.32 * clouds);
    ambient.color.lerpColors(fair.sky, _c.set(0xb2c0cc), clouds);
    waterUniforms.uWaterGlow.value = (1 - clouds) ** 1.5;
    waterUniforms.uWet.value = wet;
    sheetUniforms.uRain.value = rain;
    sheetUniforms.uPuddles.value = puddles;
    uniforms.uHeld.value = held;
    streaks.visible = splashes.visible = rain > 0.01 || held > 0.01;
  };
  const weather: Weather = {
    get rain() {
      return rain;
    },
    get wet() {
      return wet;
    },
    get held() {
      return held;
    },
    get inside() {
      return uniforms.uInside.value > 0.5;
    },
    set inside(yes) {
      uniforms.uInside.value = yes ? 1 : 0;
    },
    hideInMirror: [sky, streaks, splashes],
    set: (amount, now = false) => {
      wanted = THREE.MathUtils.clamp(amount, 0, 1);
      left = Infinity;
      if (now) {
        rain = clouds = wanted;
        wet = puddles = held = wanted > 0 ? 1 : 0;
      }
      show();
    },
    update: (dt, camera, focus) => {
      left -= dt;
      if (left <= 0) {
        wanted = wanted > 0 ? 0 : 0.45 + Math.random() * 0.55;
        left = within(wanted > 0 ? SHOWER : BETWEEN);
      }
      const toward = (from: number, to: number, seconds: number) => from + THREE.MathUtils.clamp(to - from, -dt / seconds, dt / seconds);
      // The clouds come first; it rains once they have closed, and they open after it has stopped.
      clouds = wanted > 0 ? toward(clouds, 1, 14) : rain > 0.15 ? clouds : toward(clouds, 0, 26);
      rain = toward(rain, clouds > 0.75 ? wanted : 0, 12);
      wet = rain > 0.05 ? toward(wet, 1, 22 / rain) : toward(wet, 0, 110);
      puddles = wet > 0.6 && rain > 0.05 ? toward(puddles, 1, 50 / rain) : rain > 0.05 ? puddles : toward(puddles, 0, 150);
      held = rain > 0.05 ? Math.max(held, toward(held, 1, 25 / rain)) : toward(held, 0, 100);
      show();
      skyUniforms.uSkyTime.value += dt * (1 + 2 * clouds);
      uniforms.uClock.value += dt;
      uniforms.uFocus.value.copy(focus);
      sky.position.setFromMatrixPosition(camera.matrixWorld);
      // Some of the drops are real enough to send out rings that spread and cross.
      owed += dt * 110 * rain;
      for (; owed > 1; owed--) events.touch(focus.x + (Math.random() - 0.5) * 18, focus.z + (Math.random() - 0.5) * 18);
    },
  };
  if (start === 'rain') weather.set(1, true);
  show();
  return weather;
}
