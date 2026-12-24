/**
 * Controls for a phone or tablet, laid over the game's HUD (docs/playing-on-a-phone.md).
 *
 * - Left side: a stick that appears where the thumb goes down. How far it is pushed says how fast he goes,
 *   as a pad's stick does (`moveAnalog`).
 * - Right side: drag to turn the camera; pinch anywhere with two fingers to zoom.
 * - Buttons, bottom right: strike (held: swing after swing), use, roll, tool, block (held). Top: pause.
 * - The ring (bottom right, "Do"): press, drag toward an action and let go. Everything that is only a key on the
 *   keyboard (kneel, sit, lie down, the reader...) is there, pressed as the keyboard would, so it needs no button
 *   of its own. Let go near the middle and nothing happens.
 *
 * Shown on a touch screen (`pointer: coarse`), or anywhere with `?touch`; `?notouch` hides them.
 */
import type { Input } from './input';

export function wantsTouchControls(): boolean {
  const params = new URLSearchParams(location.search);
  if (params.has('notouch')) return false;
  if (params.has('touch')) return true;
  return window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 1;
}

/** How far, in CSS pixels, the stick's knob goes from its centre at full push. */
const STICK_RADIUS = 56;

/** Keep a finger's moves coming to the element it went down on (refused for a pointer the browser does not know). */
const capture = (el: HTMLElement, id: number) => {
  try {
    el.setPointerCapture(id);
  } catch {
    /* a scripted pointer: its moves are sent to the element anyway */
  }
};
/** Drag on the right side, in CSS pixels, counts as this many mouse pixels. */
const LOOK_GAIN = 1.6;

const BUTTONS: Array<{ label: string; action: 'attack' | 'use' | 'roll' | 'tool' | 'block' }> = [
  { label: 'Strike', action: 'attack' },
  { label: 'Use', action: 'use' },
  { label: 'Roll', action: 'roll' },
  { label: 'Tool', action: 'tool' },
  { label: 'Block', action: 'block' },
];

/**
 * Keys that features read (features.ts: `step.input.keysPressed`), given a button: the button presses the key as the
 * keyboard does, so the feature needs nothing for touch. Shown top right, left of the pause.
 */
const KEY_BUTTONS: Array<{ label: string; code: string; title: string }> = [
  // The gift of size (gift/sizeGift.ts): what he aims at, one size smaller, one size bigger.
  { label: '－', code: 'KeyZ', title: 'Smaller' },
  { label: '＋', code: 'KeyX', title: 'Bigger' },
  // Built small (gift/smallBuild.ts): shown only while the parts of a thing lie near him.
  { label: '✦', code: 'KeyC', title: 'Build it small' },
  // The journey of the gift (gift/journey.ts): its page of seven pictures.
  { label: '◔', code: 'KeyV', title: 'The journey of the gift' },
  // The stall (people/trade.ts): buy the toy he stands by, or sell what lies by the cloth. Shown only at the stall.
  { label: '●', code: 'KeyT', title: 'Trade' },
];

/**
 * The ring of actions that are keys on the keyboard (game.ts TRY_KEYS and features' keys), in order round the ring
 * from the top, clockwise. A key that starts a pose (kneel, sit, lie down) is pressed again from the ring to come out.
 */
const RING: Array<{ label: string; code: string }> = [
  { label: 'Kneel', code: 'Digit0' },
  { label: 'Sit', code: 'KeyG' },
  { label: 'Lie down', code: 'KeyB' },
  { label: 'Stretch', code: 'KeyI' },
  { label: 'Hand', code: 'KeyO' },
  { label: 'Pow', code: 'KeyP' },
  { label: 'Read', code: 'KeyR' },
];
/** How far from the middle, in CSS pixels, the ring's actions sit, and how far a drag must go to choose one. */
const RING_RADIUS = 92;
const RING_CHOOSE = 34;

export function addTouchControls(hud: HTMLElement, input: Input): HTMLElement {
  const layer = document.createElement('div');
  layer.id = 'touch-controls';
  layer.innerHTML = `
    <div id="touch-look"></div>
    <div id="touch-move"><div class="touch-stick hidden"><div class="touch-knob"></div></div></div>
    <button id="touch-pause" class="touch-btn" aria-label="Pause">❚❚</button>
    <div id="touch-keys">${KEY_BUTTONS.map((b) => `<button class="touch-btn" data-code="${b.code}" aria-label="${b.title}">${b.label}</button>`).join('')}</div>
    <div id="touch-buttons">${BUTTONS.map((b) => `<button class="touch-btn" data-action="${b.action}">${b.label}</button>`).join('')}<button class="touch-btn" id="touch-do" aria-label="Actions: press, drag to one, let go">Do</button></div>
    <div id="touch-ring" class="hidden">${RING.map((r, i) => {
      const a = (i / RING.length) * Math.PI * 2;
      return `<div class="touch-ring-item" style="transform: translate(${(Math.sin(a) * RING_RADIUS).toFixed(1)}px, ${(-Math.cos(a) * RING_RADIUS).toFixed(1)}px)">${r.label}</div>`;
    }).join('')}</div>`;
  hud.appendChild(layer);

  const moveZone = layer.querySelector<HTMLElement>('#touch-move')!;
  const lookZone = layer.querySelector<HTMLElement>('#touch-look')!;
  const stick = layer.querySelector<HTMLElement>('.touch-stick')!;
  const knob = layer.querySelector<HTMLElement>('.touch-knob')!;

  // ----- The stick -----
  let stickId: number | null = null;
  let cx = 0;
  let cy = 0;
  const setKnob = (dx: number, dy: number) => {
    const len = Math.hypot(dx, dy);
    const k = len > STICK_RADIUS ? STICK_RADIUS / len : 1;
    knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    // A small dead zone, then the push straight through to full at the rim.
    const push = Math.min(1, len / STICK_RADIUS);
    const live = push < 0.12 ? 0 : (push - 0.12) / 0.88;
    input.touchMove(len > 0 ? (dx / len) * live : 0, len > 0 ? (dy / len) * live : 0);
  };
  moveZone.addEventListener('pointerdown', (e) => {
    if (stickId !== null) return;
    e.preventDefault();
    stickId = e.pointerId;
    capture(moveZone, e.pointerId);
    cx = e.clientX;
    cy = e.clientY;
    const box = moveZone.getBoundingClientRect();
    stick.style.left = `${cx - box.left}px`;
    stick.style.top = `${cy - box.top}px`;
    stick.classList.remove('hidden');
    setKnob(0, 0);
  });
  moveZone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== stickId) return;
    setKnob(e.clientX - cx, e.clientY - cy);
  });
  const endStick = (e: PointerEvent) => {
    if (e.pointerId !== stickId) return;
    stickId = null;
    stick.classList.add('hidden');
    input.touchMove(0, 0);
  };
  moveZone.addEventListener('pointerup', endStick);
  moveZone.addEventListener('pointercancel', endStick);

  // ----- Looking and pinching -----
  const looking = new Map<number, { x: number; y: number }>();
  let pinchFrom = 0;
  const spread = () => {
    const [a, b] = [...looking.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  lookZone.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    capture(lookZone, e.pointerId);
    looking.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (looking.size === 2) pinchFrom = spread();
  });
  lookZone.addEventListener('pointermove', (e) => {
    const last = looking.get(e.pointerId);
    if (!last) return;
    if (looking.size === 1) {
      input.touchLook((e.clientX - last.x) * LOOK_GAIN, (e.clientY - last.y) * LOOK_GAIN);
    }
    last.x = e.clientX;
    last.y = e.clientY;
    if (looking.size === 2) {
      const now = spread();
      // Fingers apart zoom in (a negative wheel step), together zoom out: about one wheel step per 60 px.
      if (pinchFrom > 0) input.touchZoom((pinchFrom - now) / 60);
      pinchFrom = now;
    }
  });
  const endLook = (e: PointerEvent) => {
    looking.delete(e.pointerId);
    pinchFrom = looking.size === 2 ? spread() : 0;
  };
  lookZone.addEventListener('pointerup', endLook);
  lookZone.addEventListener('pointercancel', endLook);

  // ----- Buttons -----
  // A button is held while the finger is on it; the input sees even a tap shorter than a frame.
  const press = (el: HTMLElement, action: Parameters<Input['touchButton']>[0]) => {
    const down = (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      capture(el, e.pointerId);
      el.classList.add('down');
      input.touchButton(action, true);
    };
    const up = () => {
      el.classList.remove('down');
      input.touchButton(action, false);
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    // The game starts or resumes on a click on its page; a button must not also do that.
    el.addEventListener('click', (e) => e.stopPropagation());
  };
  for (const b of BUTTONS) press(layer.querySelector<HTMLElement>(`[data-action="${b.action}"]`)!, b.action);
  press(layer.querySelector<HTMLElement>('#touch-pause')!, 'pause');
  // A key button: down and up as the key would go, on the window, where the game's input hears keys.
  for (const b of KEY_BUTTONS) {
    const el = layer.querySelector<HTMLElement>(`[data-code="${b.code}"]`)!;
    const key = (type: 'keydown' | 'keyup') => window.dispatchEvent(new KeyboardEvent(type, { code: b.code, key: b.code.slice(3).toLowerCase() }));
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      el.classList.add('down');
      key('keydown');
    });
    const up = () => {
      el.classList.remove('down');
      key('keyup');
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('click', (e) => e.stopPropagation());
  }

  // ----- The ring: press "Do", drag toward an action, let go -----
  const doButton = layer.querySelector<HTMLElement>('#touch-do')!;
  const ring = layer.querySelector<HTMLElement>('#touch-ring')!;
  const items = [...ring.querySelectorAll<HTMLElement>('.touch-ring-item')];
  let ringId: number | null = null;
  let rx = 0;
  let ry = 0;
  // (The way is read from where the finger went down, not from the ring's middle: near the screen's edge the ring is
  // moved in to be seen, and a finger let go where it went down must choose nothing.)
  let sx = 0;
  let sy = 0;
  let chosen = -1;
  const choose = (dx: number, dy: number) => {
    const far = Math.hypot(dx, dy);
    // Round the ring from the top, clockwise, as the items are laid out; the nearest by angle.
    const angle = (Math.atan2(dx, -dy) + Math.PI * 2) % (Math.PI * 2);
    chosen = far < RING_CHOOSE ? -1 : Math.round(angle / ((Math.PI * 2) / RING.length)) % RING.length;
    items.forEach((el, i) => el.classList.toggle('chosen', i === chosen));
  };
  doButton.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (ringId !== null) return;
    ringId = e.pointerId;
    capture(doButton, e.pointerId);
    doButton.classList.add('down');
    // The ring is centred on the finger, kept on the screen.
    const margin = RING_RADIUS + 40;
    rx = Math.min(Math.max(e.clientX, margin), window.innerWidth - margin);
    ry = Math.min(Math.max(e.clientY, margin), window.innerHeight - margin);
    const box = layer.getBoundingClientRect();
    ring.style.left = `${rx - box.left}px`;
    ring.style.top = `${ry - box.top}px`;
    ring.classList.remove('hidden');
    sx = e.clientX;
    sy = e.clientY;
    choose(0, 0);
  });
  doButton.addEventListener('pointermove', (e) => {
    if (e.pointerId === ringId) choose(e.clientX - sx, e.clientY - sy);
  });
  const endRing = (e: PointerEvent, cancelled: boolean) => {
    if (e.pointerId !== ringId) return;
    ringId = null;
    doButton.classList.remove('down');
    ring.classList.add('hidden');
    const pick = cancelled ? -1 : chosen;
    chosen = -1;
    items.forEach((el) => el.classList.remove('chosen'));
    if (pick < 0) return;
    const code = RING[pick].code;
    const key = code.startsWith('Key') ? code.slice(3).toLowerCase() : code.slice(5);
    window.dispatchEvent(new KeyboardEvent('keydown', { code, key }));
    // Up on the next frame: the game's input reads a key pressed between two frames.
    requestAnimationFrame(() => window.dispatchEvent(new KeyboardEvent('keyup', { code, key })));
  };
  doButton.addEventListener('pointerup', (e) => endRing(e, false));
  doButton.addEventListener('pointercancel', (e) => endRing(e, true));
  doButton.addEventListener('click', (e) => e.stopPropagation());

  // Nothing on the layer should start a text selection, a callout or a page zoom.
  layer.addEventListener('contextmenu', (e) => e.preventDefault());
  return layer;
}
