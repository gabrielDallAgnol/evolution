import { HeroAudio } from '../sound/audio';

/**
 * The sound lab: `?sounds`. Every sound of the game at a button: once, or in the rhythm it has in
 * play, with its picture (loudness over time, and below it which pitches it is made of) and its numbers.
 *
 * From a script: `npm run play -- sounds=all` (see docs/sounds.md), or `__SOUNDS__` in the page.
 */

type Play = (a: HeroAudio, i: number) => void;
interface Sound {
  name: string;
  /** In words, for whoever is looking for "that one". */
  when: string;
  play: Play;
  /** Seconds between one and the next as heard in play. */
  every: number;
}

/** Seconds from step to step, walking and running. */
const [WALK, RUN] = [0.52, 0.3];
export const SOUNDS: Sound[] = [
  { name: 'step grass walk', when: 'walking on grass', play: (a) => a.footstep('grass', 0.38), every: WALK },
  { name: 'step grass run', when: 'running on grass', play: (a) => a.footstep('grass', 1), every: RUN },
  { name: 'step path run', when: 'running on the track', play: (a) => a.footstep('path', 1), every: RUN },
  { name: 'step wood walk', when: 'on the ladder', play: (a) => a.footstep('wood', 0.38), every: WALK },
  { name: 'step water walk', when: 'walking in the shallows', play: (a) => a.splash(0.6, 0.15), every: WALK },
  { name: 'step water run', when: 'running in the shallows', play: (a) => a.splash(1, 0.12), every: RUN },
  { name: 'step water deep', when: 'wading to the hips', play: (a) => a.splash(0.5, 0.55), every: 0.7 },
  { name: 'step wet ground', when: 'running on grass in the rain', play: (a) => (a.footstep('grass', 1), a.splash(0.18, 0)), every: RUN },
  { name: 'skid', when: 'stopping short', play: (a) => a.skid('grass'), every: 0.9 },
  { name: 'roll', when: 'rolling', play: (a) => a.roll(), every: 0.9 },
  { name: 'swing hand', when: 'punching the air', play: (a, i) => a.swing(null, i % 3), every: 0.45 },
  { name: 'swing axe', when: 'the axe coming down', play: (a) => a.swing('axe'), every: 1 },
  { name: 'hit wood hand', when: 'punching a tree', play: (a) => (a.swing(null), lateBy(a, 0.14, () => a.impact('fist'))), every: 0.6 },
  { name: 'hit wood axe', when: 'the axe biting', play: (a) => a.impact('axe'), every: 1 },
  { name: 'hit slime', when: 'hitting a slime', play: (a) => a.slimeHurt(), every: 0.6 },
  { name: 'hit rabbit', when: 'hitting a rabbit', play: (a) => a.rabbitHurt(), every: 0.6 },
  { name: 'hit boar', when: 'hitting the boar', play: (a) => a.boarHurt(), every: 0.6 },
  { name: 'hurt', when: 'being hit', play: (a) => a.hit(), every: 0.9 },
  { name: 'wood crack', when: 'a tree giving way', play: (a) => a.woodCrack(), every: 1.2 },
  { name: 'tree fall', when: 'a tree coming down', play: (a) => a.treeFall(), every: 1.5 },
  { name: 'lift', when: 'lifting a log', play: (a, i) => a.liftOrDrop(i % 2 === 0), every: 0.7 },
  { name: 'pickup', when: 'picking something up', play: (a) => a.pickup(), every: 0.6 },
  { name: 'size grow', when: 'the gift making a thing bigger', play: (a) => a.sizeGrow(), every: 0.9 },
  { name: 'size shrink', when: 'the gift making a thing smaller', play: (a) => a.sizeShrink(), every: 0.8 },
  { name: 'size snap', when: 'a changed thing snapping back to its size', play: (a) => a.sizeSnap(), every: 0.8 },
  { name: 'size refuse', when: 'the gift refusing a thing far past his reach', play: (a) => a.sizeRefuse(), every: 0.9 },
  { name: 'tool', when: 'taking out and putting away the axe', play: (a, i) => a.toolEquip('axe', i % 2 === 0), every: 0.7 },
  { name: 'slime hop', when: 'a slime hopping', play: (a, i) => (i % 2 ? a.slimeLand(0.8) : a.slimeHop(1)), every: 0.4 },
  { name: 'rabbit land', when: 'a rabbit landing', play: (a) => a.rabbitLand(0.8), every: 0.35 },
  { name: 'boar step', when: 'the boar walking', play: (a) => a.boarStep(0.8), every: 0.25 },
  { name: 'boar snort', when: 'the boar snorting', play: (a) => a.boarSnort(1), every: 1 },
  { name: 'fish sip', when: 'a fish sipping at the surface', play: (a) => a.fishSurface(0, 1), every: 0.6 },
  { name: 'fish splash', when: 'a fish coming down from a leap', play: (a) => a.fishSurface(1, 1), every: 1 },
  { name: 'bird wings', when: 'a bird taking off', play: (a) => a.birdWings(1), every: 0.9 },
  { name: 'bird song', when: 'a bird singing on a branch', play: (a, i) => a.birdSong(1, i), every: 1.6 },
  { name: 'lap', when: 'an animal drinking', play: (a, i) => a.lap(1, [0, 0.4, 1][i % 3]), every: 0.45 },
  { name: 'munch', when: 'a fruit being eaten', play: (a) => a.munch(1, 0.5), every: 1.1 },
  { name: 'gulp', when: 'the hero swallowing', play: (a) => a.gulp(1), every: 0.6 },
  { name: 'rain', when: 'rain, heard in the open', play: (a, i) => i === 0 && a.weather(1, 99), every: 1 },
  { name: 'stream', when: 'standing at the water', play: (a, i) => i === 0 && a.weather(0, 0), every: 1 },
  { name: 'falls', when: 'at the edge, beside the falls', play: (a, i) => i === 0 && a.cliff(8, 0), every: 1 },
  { name: 'bell', when: 'the village bell, heard from the cliff', play: (a) => a.villageBell(1), every: 9 },
  { name: 'wind', when: 'at the cliff\'s edge, away from the falls', play: (a, i) => i === 0 && a.cliff(9999, 1), every: 1 },
];
const lateBy = (a: HeroAudio, seconds: number, play: () => void) => {
  a.later += seconds;
  play();
  a.later -= seconds;
};

const RATE = 44100;
const TIMES = 8;

/** Record a sound without playing it: so many in a row, so far apart. */
async function record(sound: Sound, times: number, every: number): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil(RATE * (0.02 + every * times + 0.7)), RATE);
  const audio = new HeroAudio();
  audio.useContext(ctx);
  for (let i = 0; i < times; i++) {
    audio.later = 0.02 + i * every;
    sound.play(audio, i);
  }
  return ctx.startRendering();
}

export interface Numbers {
  sound: string;
  /** Highest point, in decibels under the loudest there can be. Above -1 it breaks up. */
  'peak dB': number;
  /** How loud its loudest twentieth of a second is, as ears weigh pitches. */
  'loud dB': number;
  /** Milliseconds from its start to its loudest, and until it has fallen by 20 dB, which is about as long as it is noticed. */
  'rise ms': number;
  'heard ms': number;
  /** The middle of its pitches. */
  'pitch Hz': number;
  /** 0 a whistle .. 100 plain static. */
  'static %': number;
  /** 100 when each one is the same as the last, which is what makes steps sound like a machine. */
  'alike %': number;
}

const db = (x: number) => 20 * Math.log10(Math.max(x, 1e-6));

/** Power at each pitch of `size` points from `at`. */
function spectrum(x: Float32Array, at: number, size: number): Float32Array {
  const re = new Float32Array(size);
  const im = new Float32Array(size);
  for (let i = 0; i < size; i++) re[i] = (x[at + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1)));
  for (let i = 1, j = 0; i < size; i++) {
    let bit = size >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) [re[i], re[j]] = [re[j], re[i]];
  }
  for (let len = 2; len <= size; len <<= 1) {
    const a = (-2 * Math.PI) / len;
    for (let i = 0; i < size; i += len) {
      for (let k = 0; k < len / 2; k++) {
        const [c, s] = [Math.cos(a * k), Math.sin(a * k)];
        const [p, q] = [i + k, i + k + len / 2];
        const [tr, ti] = [re[q] * c - im[q] * s, re[q] * s + im[q] * c];
        re[q] = re[p] - tr;
        im[q] = im[p] - ti;
        re[p] += tr;
        im[p] += ti;
      }
    }
  }
  return Float32Array.from({ length: size / 2 }, (_, i) => re[i] * re[i] + im[i] * im[i]);
}
/** How much ears make of a pitch (the A curve), as power. */
const ear = (f: number) => {
  const q = f * f;
  return ((12194 ** 2 * q * q) / ((q + 20.6 ** 2) * Math.sqrt((q + 107.7 ** 2) * (q + 737.9 ** 2)) * (q + 12194 ** 2)) / 0.794) ** 2;
};

async function measure(sound: Sound): Promise<Numbers> {
  const ongoing = ['rain', 'stream', 'falls', 'wind'].includes(sound.name);
  const gap = ongoing ? 1 : 1.6;
  const times = ongoing ? 4 : 6;
  const buffer = await record(sound, times, gap);
  const [l, r] = [buffer.getChannelData(0), buffer.getChannelData(1)];
  const x = l.map((v, i) => (v + r[i]) / 2);
  const each: Array<Omit<Numbers, 'sound' | 'alike %'>> = [];
  const shapes: number[][] = [];
  for (let i = ongoing ? 2 : 0; i < times; i++) {
    const one = x.subarray(Math.round((0.02 + i * gap) * RATE), Math.round((0.02 + (i + 1) * gap) * RATE));
    const step = Math.round(RATE * 0.004);
    const level = Array.from({ length: Math.floor(one.length / step) }, (_, k) => Math.sqrt(one.subarray(k * step, (k + 1) * step).reduce((s, v) => s + v * v, 0) / step));
    const top = level.indexOf(Math.max(...level));
    let end = level.length - 1;
    while (end > top && level[end] < level[top] * 0.1) end--;
    const at = Math.max(0, top * step - 1024);
    const power = spectrum(one, at, 2048);
    const hz = RATE / 2048;
    let [sum, middle, logs, heard, n] = [0, 0, 0, 0, 0];
    for (let k = 2; k < power.length && k * hz < 10000; k++) {
      const p = power[k] * ear(k * hz);
      heard += p;
      sum += power[k];
      middle += p * k * hz;
      logs += Math.log(power[k] + 1e-12);
      n++;
    }
    // (2048 points under a bell-shaped window: what is left of its power is 3/8.)
    each.push({ 'peak dB': db(one.reduce((m, v) => Math.max(m, Math.abs(v)), 0)), 'loud dB': 10 * Math.log10((2 * heard) / (2048 * 2048 * 0.375) + 1e-12), 'rise ms': top * 4, 'heard ms': (end + 1) * 4, 'pitch Hz': middle / Math.max(heard, 1e-12), 'static %': (100 * Math.exp(logs / n)) / (sum / n + 1e-12) });
    // Its shape in time, and its pitches by thirds, to hold against the next one's.
    const bands: number[] = [];
    for (let f = 80; f < 9000; f *= 1.26) bands.push(Math.log10(1e-7 + power.slice(Math.max(1, Math.floor(f / hz)), Math.max(2, Math.ceil((f * 1.26) / hz))).reduce((s, v) => s + v, 0)));
    const most = Math.max(...level) || 1;
    shapes.push([...level.slice(0, 60).map((v) => (3 * v) / most), ...bands.map((b) => b / 2)]);
  }
  const mean = (key: keyof (typeof each)[number]) => each.reduce((s, e) => s + e[key], 0) / each.length;
  let apart = 0;
  for (let i = 1; i < shapes.length; i++) apart += Math.sqrt(shapes[i].reduce((s, v, k) => s + (v - shapes[i - 1][k]) ** 2, 0) / shapes[i].length);
  const out: Numbers = { sound: sound.name, 'peak dB': Math.max(...each.map((e) => e['peak dB'])), 'loud dB': mean('loud dB'), 'rise ms': mean('rise ms'), 'heard ms': mean('heard ms'), 'pitch Hz': mean('pitch Hz'), 'static %': mean('static %'), 'alike %': 100 * Math.exp(-3 * (apart / (shapes.length - 1))) };
  for (const k of Object.keys(out) as Array<keyof Numbers>) if (k !== 'sound') (out[k] as number) = Math.round(out[k] as number);
  return out;
}

/** Loudness over time above, pitch over time below (60 Hz to 12 kHz, each octave as tall as the next). */
function draw(canvas: HTMLCanvasElement, buffer: AudioBuffer): void {
  const g = canvas.getContext('2d')!;
  const [w, h] = [canvas.width, canvas.height];
  const x = buffer.getChannelData(0);
  const wave = Math.round(h * 0.28);
  g.fillStyle = '#14161c';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#8fd0c0';
  for (let i = 0; i < w; i++) {
    const part = x.subarray(Math.floor((i / w) * x.length), Math.floor(((i + 1) / w) * x.length));
    const most = part.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    const tall = Math.max(0.5, most * wave);
    g.fillRect(i, wave / 2 - tall / 2, 1, tall);
  }
  const image = g.createImageData(w, h - wave);
  for (let i = 0; i < w; i++) {
    const power = spectrum(x, Math.floor((i / w) * x.length) - 512, 1024);
    for (let j = 0; j < h - wave; j++) {
      const f = 60 * 200 ** (1 - j / (h - wave));
      const k = unit((10 * Math.log10(power[Math.min(511, Math.round(f / (RATE / 1024)))] + 1e-9) + 45) / 65);
      const o = (j * w + i) * 4;
      image.data.set([255 * Math.min(1, k * 1.7), 255 * k * k * 1.1, 255 * (0.12 + 0.5 * k * (1 - k) * 2), 255], o);
    }
  }
  g.putImageData(image, 0, wave);
}
const unit = (v: number) => Math.min(1, Math.max(0, v));

/** A recording as a .wav file. */
function wav(buffer: AudioBuffer): Uint8Array {
  const [l, r] = [buffer.getChannelData(0), buffer.getChannelData(1)];
  const out = new DataView(new ArrayBuffer(44 + l.length * 4));
  const text = (at: number, s: string) => [...s].forEach((c, i) => out.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  out.setUint32(4, 36 + l.length * 4, true);
  text(8, 'WAVEfmt ');
  out.setUint32(16, 16, true);
  out.setUint16(20, 1, true);
  out.setUint16(22, 2, true);
  out.setUint32(24, RATE, true);
  out.setUint32(28, RATE * 4, true);
  out.setUint16(32, 4, true);
  out.setUint16(34, 16, true);
  text(36, 'data');
  out.setUint32(40, l.length * 4, true);
  for (let i = 0; i < l.length; i++) [l, r].forEach((c, k) => out.setInt16(44 + i * 4 + k * 2, Math.max(-1, Math.min(1, c[i])) * 32767, true));
  return new Uint8Array(out.buffer);
}

/**
 * What is wrong with a sound, in words. The limits come from the sounds that were complained of on 14 December 2026
 * (see docs/sounds.md). They catch what is broken; whether a sound is good is for ears.
 */
export function wrong(n: Numbers): string[] {
  const out: string[] = [];
  const say = (bad: boolean, what: string) => bad && out.push(what);
  say(n['peak dB'] > -3, 'so loud that two at once break up');
  if (n.sound.startsWith('step')) {
    // (Steps sit far under the birds: the owner stood still to hear them. 15 December 2026.)
    say(n['loud dB'] > -46, 'too loud for something heard three times a second');
    say(n['loud dB'] < -58, 'too quiet to hear');
    say(n['heard ms'] < 60, 'a click: gone before it is heard as a step');
    say(n['static %'] > 12, 'static');
    say(n['alike %'] > 60, 'every step the same');
    // (Low and sudden is a knuckle on a door: 15 December 2026, steps that were two low thuds.)
    say(n.sound.startsWith('step grass') || n.sound.startsWith('step path') ? n['pitch Hz'] < 600 && n['rise ms'] < 8 : false, 'a knock, not a foot on the ground');
  }
  if (n.sound.startsWith('hit')) {
    say(n['loud dB'] < -37, 'a blow no louder than a swing');
    say(n['static %'] > 12, 'static');
    say(n['pitch Hz'] < 200, 'a low note and no knock');
  }
  return out;
}

const matching = (words: string) => (words === 'all' ? SOUNDS : SOUNDS.filter((s) => words.split(',').some((w) => s.name.includes(w.trim()))));

export function startSoundLab(): void {
  document.getElementById('app')?.remove();
  document.getElementById('toast')?.remove();
  document.title = 'Sound lab';
  document.body.style.cssText = 'margin:0;background:#1d2028;color:#e8e6df;font:14px/1.4 ui-sans-serif,system-ui,sans-serif;overflow:auto;height:100vh';
  const page = document.createElement('div');
  page.id = 'sound-lab';
  page.style.cssText = 'padding:16px 20px;max-width:1180px';
  page.innerHTML = `<h2 style="margin:0 0 4px">Sound lab</h2><p style="margin:0 0 14px;opacity:.75">Click a picture or a button to listen. "In play" is the rhythm you hear in the game. Above: loudness. Below: pitch, low to high.</p>`;
  document.body.appendChild(page);
  let speakers: AudioContext | null = null;
  let playing: AudioBufferSourceNode | null = null;
  const listen = (buffer: AudioBuffer) => {
    speakers ??= new AudioContext();
    void speakers.resume();
    playing?.stop();
    playing = speakers.createBufferSource();
    playing.buffer = buffer;
    playing.connect(speakers.destination);
    playing.start();
  };
  for (const sound of SOUNDS) {
    const row = document.createElement('div');
    row.style.cssText = 'display:grid;grid-template-columns:190px 150px 460px 1fr;gap:14px;align-items:center;padding:7px 0;border-top:1px solid #343845';
    const canvas = Object.assign(document.createElement('canvas'), { width: 460, height: 92 });
    canvas.style.cursor = 'pointer';
    const button = (text: string, times: number) => {
      const b = document.createElement('button');
      b.textContent = text;
      b.style.cssText = 'margin:2px;padding:5px 9px;font:inherit;border:0;border-radius:5px;background:#3b4252;color:#fff;cursor:pointer';
      b.onclick = () => void record(sound, times, sound.every).then(listen);
      return b;
    };
    const title = document.createElement('div');
    title.innerHTML = `<b>${sound.name}</b><br><span style="opacity:.7">${sound.when}</span>`;
    const buttons = document.createElement('div');
    buttons.append(button('Once', 1), button('In play', TIMES));
    const numbers = document.createElement('div');
    numbers.style.cssText = 'font:12px/1.45 ui-monospace,Menlo,monospace;opacity:.85;white-space:pre-line';
    row.append(title, buttons, canvas, numbers);
    page.appendChild(row);
    canvas.onclick = () => void record(sound, TIMES, sound.every).then(listen);
    void record(sound, 4, sound.every).then((b) => draw(canvas, b));
    void measure(sound).then((n) => (numbers.textContent = Object.entries(n).filter(([k]) => k !== 'sound').map(([k, v]) => `${k} ${v}`).join(' · ') + wrong(n).map((w) => `\n! ${w}`).join('')));
  }
  (window as unknown as Record<string, unknown>).__SOUNDS__ = {
    measure: (words: string) => Promise.all(matching(words).map(measure)),
    wrong,
    /** Recordings in the rhythm of play, each as [name, base64 of a .wav]. */
    wavs: async (words: string) => {
      const out: Array<[string, string]> = [];
      for (const s of matching(words)) {
        const bytes = wav(await record(s, TIMES, s.every));
        let text = '';
        for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
        out.push([s.name, btoa(text)]);
      }
      return out;
    },
    picture: async (words: string) => {
      const list = matching(words);
      const all = Object.assign(document.createElement('canvas'), { width: 1200, height: list.length * 150 });
      const g = all.getContext('2d')!;
      for (const [i, s] of list.entries()) {
        const c = Object.assign(document.createElement('canvas'), { width: 1200, height: 146 });
        draw(c, await record(s, 4, s.every));
        g.drawImage(c, 0, i * 150);
        g.fillStyle = '#fff';
        g.font = '15px sans-serif';
        g.fillText(s.name, 8, i * 150 + 17);
      }
      return all.toDataURL('image/jpeg', 0.9);
    },
  };
}
