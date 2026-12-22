/**
 * Keyboard, mouse, gamepad and touch (touchControls.ts) input, read once per frame as game actions.
 * `pressed` flags are true only on the frame the action went down.
 */
export interface InputFrame {
  /** -1 (left of the camera) .. 1 (right of it) */
  moveX: number;
  /** -1 (away from the camera) .. 1 (toward it) */
  moveZ: number;
  /** Mouse movement since the last frame, in pixels (only while the pointer is captured). */
  lookDX: number;
  lookDY: number;
  /** Camera turn from the arrow keys or the right stick, -1 .. 1 on each axis. */
  lookRateX: number;
  lookRateY: number;
  attackPressed: boolean;
  rollPressed: boolean;
  blockHeld: boolean;
  /** Enter / Start: begin from the title, confirm */
  confirmPressed: boolean;
  /** Esc / Select: pause */
  pausePressed: boolean;
  /** Still held down: swing after swing. */
  attackHeld: boolean;
  /** Shift: run instead of walk. (A stick does this by how far it is pushed: see `moveAnalog`.) */
  runHeld: boolean;
  /** True when the movement came from a stick, whose push already says how fast to go. */
  moveAnalog: boolean;
  /** E / pad Y: use what the hero is facing */
  usePressed: boolean;
  /** Q / pad up: take the next carried tool in hand */
  toolPressed: boolean;
  /** Dev key (T): put on the next placeholder armour piece */
  debugArmourPressed: boolean;
  /** Dev keys: take a hit (H), get knocked down (N) */
  debugHitPressed: boolean;
  debugKnockPressed: boolean;
  /** Scroll-wheel zoom delta (positive zooms out, negative zooms in). */
  zoomDelta: number;
  /** M: toggle hero sound mute */
  mutePressed: boolean;
  /** Number keys 1..5: jump directly to gear tier 0..4 (null when none pressed). */
  gearTierPressed: number | null;
  /** Every key that went down this frame (KeyboardEvent.code, such as 'KeyR'), whether the game uses it or not: for features (features.ts). */
  keysPressed: ReadonlySet<string>;
}

const KEY_ACTIONS: Record<string, keyof Held> = {
  KeyA: 'left',
  KeyD: 'right',
  KeyW: 'up',
  KeyS: 'down',
  ArrowLeft: 'lookLeft',
  ArrowRight: 'lookRight',
  ArrowUp: 'lookUp',
  ArrowDown: 'lookDown',
  KeyJ: 'attack',
  Space: 'roll',
  KeyL: 'roll',
  ShiftLeft: 'run',
  ShiftRight: 'run',
  KeyE: 'use',
  KeyK: 'block',
  Enter: 'confirm',
  Escape: 'pause',
  KeyQ: 'tool',
  KeyT: 'debugArmour',
  KeyH: 'debugHit',
  KeyN: 'debugKnock',
  KeyM: 'mute',
  Digit1: 'tier0',
  Digit2: 'tier1',
  Digit3: 'tier2',
  Digit4: 'tier3',
  Digit5: 'tier4',
};

interface Held {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  lookLeft: boolean;
  lookRight: boolean;
  lookUp: boolean;
  lookDown: boolean;
  attack: boolean;
  roll: boolean;
  block: boolean;
  confirm: boolean;
  pause: boolean;
  tool: boolean;
  debugArmour: boolean;
  debugHit: boolean;
  debugKnock: boolean;
  run: boolean;
  use: boolean;
  mute: boolean;
  tier0: boolean;
  tier1: boolean;
  tier2: boolean;
  tier3: boolean;
  tier4: boolean;
}

/** A stick pushed less than this is at rest (a worn one never comes quite back to the middle). */
const LOOK_DEAD = 0.18;

const emptyHeld = (): Held => ({
  left: false,
  right: false,
  up: false,
  down: false,
  lookLeft: false,
  lookRight: false,
  lookUp: false,
  lookDown: false,
  attack: false,
  roll: false,
  block: false,
  confirm: false,
  pause: false,
  tool: false,
  debugArmour: false,
  debugHit: false,
  debugKnock: false,
  run: false,
  use: false,
  mute: false,
  tier0: false,
  tier1: false,
  tier2: false,
  tier3: false,
  tier4: false,
});

export class Input {
  private keys = emptyHeld();
  private mouse = emptyHeld();
  private prev = emptyHeld();
  private dragging = false;
  /** Keys that went down since the last poll, by code. */
  private typed = new Set<string>();
  /** Where the mouse is not captured, a click that did not drag the view is an attack. Set by the game. */
  clickAttacks = false;
  private dragged = 0;
  private pressedAt = 0;
  private clicked = false;
  private mouseDX = 0;
  private mouseDY = 0;
  private wheelDelta = 0;
  /** From the touch controls (touchControls.ts): buttons held, and those pressed since the last poll. */
  private touch = emptyHeld();
  private touchTapped = emptyHeld();
  private touchStickX = 0;
  private touchStickZ = 0;

  constructor(target: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (!e.repeat) this.typed.add(e.code);
      const action = KEY_ACTIONS[e.code];
      if (!action) return;
      e.preventDefault();
      this.keys[action] = true;
    });
    window.addEventListener('keyup', (e) => {
      const action = KEY_ACTIONS[e.code];
      if (action) this.keys[action] = false;
    });
    // Losing focus mid-press would leave keys stuck down.
    window.addEventListener('blur', () => {
      this.typed.clear();
      this.keys = emptyHeld();
      this.touch = emptyHeld();
      this.touchStickX = 0;
      this.touchStickZ = 0;
      this.mouse = emptyHeld();
      this.dragging = false;
    });
    // With the mouse captured, left click attacks and right click blocks. Where the browser
    // refuses to capture it (an embedded preview, for one), dragging turns the camera instead.
    target.addEventListener('mousedown', (e) => {
      const captured = document.pointerLockElement === target;
      if (!captured) {
        this.dragging = true;
        this.dragged = 0;
        this.pressedAt = performance.now();
      }
      if (e.button === 0 && captured) this.mouse.attack = true;
      if (e.button === 2 && captured) this.mouse.block = true;
    });
    window.addEventListener('mouseup', (e) => {
      if (this.dragging && this.clickAttacks && e.button === 0 && this.dragged < 6 && performance.now() - this.pressedAt < 300) this.clicked = true;
      this.dragging = false;
      if (e.button === 0) this.mouse.attack = false;
      if (e.button === 2) this.mouse.block = false;
    });
    target.addEventListener('contextmenu', (e) => e.preventDefault());
    target.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.wheelDelta += Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 120) / 120;
      },
      { passive: false }
    );
    window.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== target && !this.dragging) return;
      this.dragged += Math.abs(e.movementX) + Math.abs(e.movementY);
      this.mouseDX += e.movementX;
      this.mouseDY += e.movementY;
    });
  }

  /** A touch stick, -1..1 on each axis (screen right, screen down); its push is how fast, as a pad's stick. */
  touchMove(x: number, z: number): void {
    this.touchStickX = x;
    this.touchStickZ = z;
  }

  /** A finger dragged to turn the camera, in mouse pixels. */
  touchLook(dx: number, dy: number): void {
    this.mouseDX += dx;
    this.mouseDY += dy;
  }

  /** A pinch, in wheel steps (positive zooms out). */
  touchZoom(steps: number): void {
    this.wheelDelta += steps;
  }

  touchButton(action: 'attack' | 'use' | 'roll' | 'tool' | 'block' | 'pause', down: boolean): void {
    this.touch[action] = down;
    if (down) this.touchTapped[action] = true;
  }

  /** Call once per frame. */
  poll(): InputFrame {
    const now = emptyHeld();
    let stickX = 0;
    let stickZ = 0;
    let lookRateX = 0;
    let lookRateY = 0;

    for (const key of Object.keys(now) as Array<keyof Held>) {
      now[key] = this.keys[key] || this.mouse[key] || this.touch[key] || this.touchTapped[key];
    }
    this.touchTapped = emptyHeld();
    if (Math.hypot(this.touchStickX, this.touchStickZ) > 0) {
      stickX = this.touchStickX;
      stickZ = this.touchStickZ;
    }

    now.attack ||= this.clicked;
    this.clicked = false;

    // Standard-mapping gamepad: X attack, Y use, A or B roll, bumpers/triggers block, d-pad up next tool.
    const pad = navigator.getGamepads?.().find((p) => p && p.connected && p.mapping === 'standard');
    if (pad) {
      const b = (i: number) => Boolean(pad.buttons[i]?.pressed);
      const ax = pad.axes[0] ?? 0;
      const ay = pad.axes[1] ?? 0;
      if (Math.hypot(ax, ay) > 0.25 && stickX === 0 && stickZ === 0) {
        stickX = ax;
        stickZ = ay;
      }
      const rx = pad.axes[2] ?? 0;
      const ry = pad.axes[3] ?? 0;
      // The view starts from nothing at the edge of the dead zone and turns slowly near it, for fine aiming. The push
      // is judged as one, whichever way it goes: judged by axis, a shallow diagonal snapped to a straight line.
      const push = Math.hypot(rx, ry);
      if (push > LOOK_DEAD) {
        const rate = Math.pow(Math.min(1, (push - LOOK_DEAD) / (1 - LOOK_DEAD)), 1.6) / push;
        lookRateX = rx * rate;
        lookRateY = ry * rate;
      }
      now.left ||= b(14);
      now.right ||= b(15);
      now.use ||= b(3);
      now.tool ||= b(12);
      now.attack ||= b(2);
      now.roll ||= b(0) || b(1);
      now.block ||= b(4) || b(5) || b(6) || b(7);
      now.confirm ||= b(9);
      now.pause ||= b(8);
    }

    let moveX = (now.right ? 1 : 0) - (now.left ? 1 : 0);
    let moveZ = (now.down ? 1 : 0) - (now.up ? 1 : 0);
    let moveAnalog = false;
    if (moveX === 0 && moveZ === 0) {
      moveX = stickX;
      moveZ = stickZ;
      moveAnalog = moveX !== 0 || moveZ !== 0;
    }
    // Diagonals are no faster than straight lines.
    const len = Math.hypot(moveX, moveZ);
    if (len > 1) {
      moveX /= len;
      moveZ /= len;
    }

    if (now.lookLeft !== now.lookRight) lookRateX = now.lookRight ? 1 : -1;
    if (now.lookUp !== now.lookDown) lookRateY = now.lookDown ? 1 : -1;

    let gearTierPressed: number | null = null;
    const tiers: Array<keyof Held> = ['tier0', 'tier1', 'tier2', 'tier3', 'tier4'];
    for (let i = 0; i < tiers.length; i++) {
      if (now[tiers[i]] && !this.prev[tiers[i]]) {
        gearTierPressed = i;
        break;
      }
    }

    const frame: InputFrame = {
      moveX,
      moveZ,
      lookDX: this.mouseDX,
      lookDY: this.mouseDY,
      lookRateX,
      lookRateY,
      attackPressed: now.attack && !this.prev.attack,
      attackHeld: now.attack,
      rollPressed: now.roll && !this.prev.roll,
      blockHeld: now.block,
      confirmPressed: now.confirm && !this.prev.confirm,
      pausePressed: now.pause && !this.prev.pause,
      toolPressed: now.tool && !this.prev.tool,
      debugHitPressed: now.debugHit && !this.prev.debugHit,
      debugKnockPressed: now.debugKnock && !this.prev.debugKnock,
      runHeld: now.run,
      moveAnalog,
      usePressed: now.use && !this.prev.use,
      debugArmourPressed: now.debugArmour && !this.prev.debugArmour,
      zoomDelta: this.wheelDelta,
      mutePressed: now.mute && !this.prev.mute,
      gearTierPressed,
      keysPressed: this.typed,
    };
    this.typed = new Set();
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.wheelDelta = 0;
    this.prev = now;
    return frame;
  }
}
