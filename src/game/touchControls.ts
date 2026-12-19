/**
 * Controls for a phone or tablet, laid over the game's HUD (docs/playing-on-a-phone.md).
 *
 * - Left side: a stick that appears where the thumb goes down. How far it is pushed says how fast he goes,
 *   as a pad's stick does (`moveAnalog`).
 * - Right side: drag to turn the camera; pinch anywhere with two fingers to zoom.
 * - Buttons, bottom right: strike (held: swing after swing), use, roll, tool, block (held). Top: pause.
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

export function addTouchControls(hud: HTMLElement, input: Input): HTMLElement {
  const layer = document.createElement('div');
  layer.id = 'touch-controls';
  layer.innerHTML = `
    <div id="touch-look"></div>
    <div id="touch-move"><div class="touch-stick hidden"><div class="touch-knob"></div></div></div>
    <button id="touch-pause" class="touch-btn" aria-label="Pause">❚❚</button>
    <div id="touch-buttons">${BUTTONS.map((b) => `<button class="touch-btn" data-action="${b.action}">${b.label}</button>`).join('')}</div>`;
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

  // Nothing on the layer should start a text selection, a callout or a page zoom.
  layer.addEventListener('contextmenu', (e) => e.preventDefault());
  return layer;
}
