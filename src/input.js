/* Input: one direction to walk in, from keys, from a held mouse, or from a thumb anywhere on the screen.
   The game needs nothing else to be played; taps on cards are plain DOM buttons. */
(function (EV) {
  'use strict';
  const I = (EV.input = { x: 0, y: 0, active: false, stick: null, tap: null });
  const keys = {};
  let el = null;
  let ptr = null;

  const KEYMAP = {
    ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r',
    ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd',
  };

  function fromKeys() {
    const x = (keys.r ? 1 : 0) - (keys.l ? 1 : 0);
    const y = (keys.d ? 1 : 0) - (keys.u ? 1 : 0);
    if (!x && !y) return false;
    const m = Math.hypot(x, y);
    I.x = x / m; I.y = y / m;
    return true;
  }

  I.update = function () {
    if (fromKeys()) { I.active = true; return; }
    if (ptr && ptr.moved) {
      const dx = ptr.x - ptr.ox, dy = ptr.y - ptr.oy;
      const m = Math.hypot(dx, dy);
      const dead = 6, full = 46;
      if (m > dead) {
        const k = Math.min(1, (m - dead) / (full - dead));
        I.x = dx / m * k; I.y = dy / m * k; I.active = true;
        /* the stick's root follows a thumb that has gone far, so turning back is always a short move */
        if (m > full * 1.5) { ptr.ox = ptr.x - dx / m * full * 1.5; ptr.oy = ptr.y - dy / m * full * 1.5; }
        I.stick = { ox: ptr.ox, oy: ptr.oy, x: ptr.x, y: ptr.y };
        return;
      }
    }
    I.stick = ptr ? { ox: ptr.ox, oy: ptr.oy, x: ptr.x, y: ptr.y } : null;
    I.x = 0; I.y = 0; I.active = false;
  };

  I.attach = function (target) {
    el = target;
    window.addEventListener('keydown', e => {
      const k = KEYMAP[e.code];
      if (k) { keys[k] = true; e.preventDefault(); }
      if (I.onKey) I.onKey(e);
    });
    window.addEventListener('keyup', e => { const k = KEYMAP[e.code]; if (k) keys[k] = false; });
    window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; ptr = null; });
    el.addEventListener('pointerdown', e => {
      /* a second finger while the first one steers is a tap of its own */
      if (ptr) { if (e.pointerId !== ptr.id) I.tap = { x: e.clientX, y: e.clientY }; return; }
      ptr = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY, moved: false, t: performance.now() };
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
      e.preventDefault();
    });
    el.addEventListener('pointermove', e => {
      if (!ptr || e.pointerId !== ptr.id) return;
      ptr.x = e.clientX; ptr.y = e.clientY;
      if (Math.hypot(ptr.x - ptr.ox, ptr.y - ptr.oy) > 6) ptr.moved = true;
    });
    const up = e => {
      if (!ptr || e.pointerId !== ptr.id) return;
      if (!ptr.moved && performance.now() - ptr.t < 350) I.tap = { x: e.clientX, y: e.clientY };
      ptr = null;
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('contextmenu', e => e.preventDefault());
  };

  I.clear = function () { for (const k in keys) keys[k] = false; ptr = null; I.x = 0; I.y = 0; I.active = false; I.stick = null; };
})(typeof globalThis !== 'undefined' ? (globalThis.EV = globalThis.EV || {}) : (window.EV = window.EV || {}));
