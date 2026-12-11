/* Sound, all made in code (no files), in the manner of Eden's sound: filtered noise beds, a bell and a
   pluck. Added here for an action game: a pool of struck-noise channels, a wolf's howl, and a slow
   tune on the five notes Eden's cues already use, which tightens as the valley gets hungrier. */
(function (EV) {
  'use strict';
  const S = (EV.sound = { on: true, tension: 0, fire: 0, wind: 0.2 });
  const AC = window.AudioContext || window.webkitAudioContext;
  const KEY = 'evolution.sound';
  try { S.on = localStorage.getItem(KEY) !== 'off'; } catch (e) { /* private mode */ }
  let ac = null, g = null, quiet = null, last = {}, hitN = 0, ev = { note: 0, pop: 0, howl: 0 }, idx = 5, flick = 1, gust = 0.5, gustT = 0.5, gustAt = 0, step = 0, stepAt = 0;
  const R = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const PENTA = [164.81, 196.0, 220.0, 246.94, 293.66, 329.63, 392.0, 440.0, 493.88, 587.33, 659.26];
  const STEP = [659.26, 783.99, 880, 987.77, 1174.66, 1318.51];

  /* iPhones mute WebAudio with the silent switch unless a media element is playing */
  function session() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* not there */ }
    if (!quiet) {
      const n = 2205, b = new Uint8Array(44 + n * 2), v = new DataView(b.buffer), w = (o, s) => { for (let i = 0; i < s.length; i++) b[o + i] = s.charCodeAt(i); };
      w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
      v.setUint32(24, 22050, true); v.setUint32(28, 44100, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
      let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
      quiet = document.createElement('audio');
      quiet.setAttribute('playsinline', ''); quiet.loop = true; quiet.preload = 'auto';
      quiet.src = 'data:audio/wav;base64,' + btoa(s);
    }
    if (quiet.paused) { const p = quiet.play(); if (p && p.catch) p.catch(() => {}); }
  }

  function unlock() {
    if (!AC || !S.on) return;
    session();
    if (!ac) {
      try { ac = new AC({ latencyHint: 'interactive' }); } catch (e) { try { ac = new AC(); } catch (e2) { return; } }
    }
    if (ac.state !== 'running' && !document.hidden) {
      const p = ac.resume(); if (p && p.catch) p.catch(() => {});
      try { const s = ac.createBufferSource(); s.buffer = ac.createBuffer(1, 1, 22050); s.connect(ac.destination); s.start(0); } catch (e) { /* fine */ }
    }
    build();
  }

  function build() {
    if (g || !ac) return;
    const gain = (v, to) => { const n = ac.createGain(); n.gain.value = v; if (to) n.connect(to); return n; };
    const filt = (type, f, q, to) => { const n = ac.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; if (to) n.connect(to); return n; };
    const pan = to => { const n = ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain(); n.connect(to); return n; };
    const loop = (buf, rate, off) => { const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.start(0, off); return s; };
    const white = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate), wd = white.getChannelData(0);
    for (let i = 0; i < wd.length; i++) wd[i] = Math.random() * 2 - 1;
    const brown = ac.createBuffer(1, ac.sampleRate * 6, ac.sampleRate), bd = brown.getChannelData(0);
    let b = 0, pk = 0;
    for (let i = 0; i < bd.length; i++) { b = (b + 0.02 * (Math.random() * 2 - 1)) / 1.02; bd[i] = b; }
    const d0 = bd[0], d1 = bd[bd.length - 1];
    for (let i = 0; i < bd.length; i++) { bd[i] -= d0 + (d1 - d0) * i / (bd.length - 1); pk = Math.max(pk, Math.abs(bd[i])); }
    for (let i = 0; i < bd.length; i++) bd[i] *= 0.9 / (pk || 1);
    const o = { gain, filt, pan };
    o.master = gain(S.on ? 0.8 : 0);
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -20; comp.knee.value = 12; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.3;
    o.master.connect(comp); comp.connect(ac.destination);
    o.amb = gain(1, o.master); o.cue = gain(0.9, o.master);
    o.musF = filt('lowpass', 2200, 0.5, gain(0.55, o.master)); o.mus = o.musF;
    const wA = loop(white, 1, 0), wB = loop(white, 0.913, 1.7), br = loop(brown, 1, 0);
    /* fire: a low roar, a hiss, and pops */
    o.fire = gain(0, o.amb); o.fireBed = gain(0.5, o.fire);
    br.connect(filt('lowpass', 650, 0.7, o.fireBed)); wA.connect(filt('highpass', 3200, 0.7, gain(0.035, o.fire)));
    o.pop = gain(0, o.fire); o.popF = filt('bandpass', 2500, 1.4, o.pop); wA.connect(o.popF);
    /* wind with gusts */
    o.wind = gain(0, o.amb); o.windF = filt('bandpass', 420, 0.6, o.wind); br.connect(o.windF);
    wB.connect(filt('bandpass', 1400, 0.9, gain(0.02, o.wind)));
    /* six struck-noise channels, so hits can overlap without making nodes */
    o.hit = [];
    for (let k = 0; k < 6; k++) { const e = gain(0, o.cue), f = filt('bandpass', 2000, 1.4, e); wA.connect(f); o.hit.push({ f, e }); }
    /* a drone under the tune */
    o.drone = gain(0, o.mus); o.droneF = filt('bandpass', 164.81, 12, o.drone); br.connect(o.droneF);
    o.drone2 = gain(0, o.mus); o.drone2F = filt('bandpass', 246.94, 12, o.drone2); br.connect(o.drone2F);
    g = o;
    setInterval(tick, 100);
  }

  const aimed = {};
  function aim(k, prm, v, tau) { if (aimed[k] !== undefined && Math.abs(aimed[k] - v) < 1e-4) return; aimed[k] = v; prm.setTargetAtTime(v, ac.currentTime, tau); }

  function bell(t, f, a, dec, att, to) {
    for (const [m, k] of [[1, 1], [2, 0.22], [3, 0.07]]) {
      const s = ac.createOscillator(), e = ac.createGain();
      s.type = 'sine'; s.frequency.value = f * m;
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(a * k, t + att); e.gain.exponentialRampToValueAtTime(0.0001, t + dec / m);
      s.connect(e); e.connect(to || g.cue); s.start(t); s.stop(t + dec / m + 0.05);
    }
  }
  function pluck(t, f, a, dec, to) {
    const s = ac.createOscillator(), lp = ac.createBiquadFilter(), e = ac.createGain();
    s.type = 'triangle'; s.frequency.value = f; lp.type = 'lowpass';
    lp.frequency.setValueAtTime(f * 5, t); lp.frequency.exponentialRampToValueAtTime(f * 1.2, t + dec * 0.6);
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(a, t + 0.004); e.gain.exponentialRampToValueAtTime(0.0001, t + dec);
    s.connect(lp); lp.connect(e); e.connect(to || g.cue); s.start(t); s.stop(t + dec + 0.05);
  }
  function strike(t, freq, a, tau) {
    const c = g.hit[hitN++ % g.hit.length];
    c.f.frequency.setValueAtTime(freq, t); c.e.gain.setValueAtTime(a, t); c.e.gain.setTargetAtTime(0, t + 0.002, tau);
  }
  function howl(t, f0, a) {
    const len = R(1.6, 2.4), p = g.pan(g.cue), lp = g.filt('lowpass', 1400, 1, p), e = g.gain(0, lp);
    if (p.pan) p.pan.value = R(-0.8, 0.8);
    const vib = ac.createOscillator(), vg = ac.createGain(); vib.frequency.value = 5.5; vg.gain.value = f0 * 0.012; vib.connect(vg); vib.start(t); vib.stop(t + len + 0.1);
    for (const [m, k] of [[1, 1], [2, 0.3], [3, 0.1]]) {
      const s = ac.createOscillator(), f = s.frequency, pg = g.gain(k, e);
      s.type = 'sine'; f.setValueAtTime(f0 * 0.62 * m, t); f.exponentialRampToValueAtTime(f0 * m, t + 0.45); f.setValueAtTime(f0 * m, t + len * 0.6); f.exponentialRampToValueAtTime(f0 * 0.8 * m, t + len);
      vg.connect(f); s.connect(pg); s.start(t); s.stop(t + len + 0.1);
    }
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(a, t + 0.3); e.gain.setValueAtTime(a, t + len * 0.65); e.gain.exponentialRampToValueAtTime(0.0001, t + len);
  }

  /* every tenth of a second: steer the beds and lay down the next third of a second of events */
  function tick() {
    if (!ac || !g || ac.state !== 'running') return;
    const now = ac.currentTime, end = now + 0.3, T = clamp(S.tension, 0, 1), paused = S.paused ? 0.25 : 1;
    aim('amb', g.amb.gain, paused, 0.5);
    flick += (R(0.75, 1.1) - flick) * 0.3;
    g.fireBed.gain.setTargetAtTime(0.5 * flick, now, 0.08);
    aim('fire', g.fire.gain, clamp(S.fire, 0, 1) * 0.7, 0.25);
    if (now > gustAt) { gustT = R(0.1, 1); gustAt = now + R(2, 7); }
    gust += (gustT - gust) * 0.06;
    const wl = clamp(S.wind + 0.5 * T, 0, 1);
    g.wind.gain.setTargetAtTime(wl * 0.4 * (0.55 + 0.45 * gust), now, 0.4);
    g.windF.frequency.setTargetAtTime(Math.round(260 + 520 * gust * (0.6 + 0.4 * wl)), now, 0.5);
    if (S.fire > 0.02) {
      if (ev.pop < now) ev.pop = now + R(0.01, 0.1);
      while (ev.pop < end) {
        const big = Math.random() < 0.12, t = ev.pop;
        g.popF.frequency.setValueAtTime(big ? R(900, 1800) : R(1800, 5200), t);
        g.pop.gain.setValueAtTime(big ? R(0.4, 0.75) : R(0.08, 0.35), t); g.pop.gain.setTargetAtTime(0, t + 0.002, big ? 0.016 : R(0.003, 0.008));
        const q = Math.random(); ev.pop += q < 0.2 ? R(0.008, 0.03) : q < 0.9 ? R(0.05, 0.3) : R(0.3, 0.9);
      }
    }
    /* the tune */
    if (S.music !== false) {
      aim('musF', g.musF.frequency, Math.round(2200 + 3800 * T), 1);
      aim('dr', g.drone.gain, 0.1 + 0.1 * T, 1.5); aim('dr2', g.drone2.gain, 0.05 + 0.12 * T, 1.5);
      aim('dr2f', g.drone2F.frequency, T > 0.6 ? 233.08 : 246.94, 2);
      if (ev.note < now) ev.note = now + 0.05;
      while (ev.note < end) {
        const beat = 60 / (54 + 50 * T) / 2;
        if (Math.random() > 0.42 - 0.3 * T) {
          idx = clamp(idx + [-2, -1, -1, 1, 1, 2][(Math.random() * 6) | 0], 0, 10);
          let f = PENTA[idx]; if (T > 0.7 && (idx === 1 || idx === 6)) f *= 0.8909;
          pluck(ev.note, f, 0.05, 1.3 - 0.9 * T, g.mus);
          if (Math.random() < 0.12) bell(ev.note, f * 2, 0.025, 2.4, 0.04, g.mus);
        }
        if (T > 0.5) pluck(ev.note, 164.81, 0.09 * T, 0.18, g.mus);
        ev.note += beat * (Math.random() < 0.2 ? 2 : 1);
      }
    }
    if (S.howls > 0) {
      if (ev.howl < now) ev.howl = now + R(4, 10);
      if (ev.howl < end) { const f0 = R(380, 520); howl(ev.howl, f0, 0.035 + 0.03 * T); if (Math.random() < 0.5) howl(ev.howl + R(0.3, 0.8), f0 * 0.75, 0.03); ev.howl += R(8, 25) / (0.3 + T + Math.min(1, S.howls / 40)); }
    }
  }

  /* one-shot sounds the game asks for by name; each kind is throttled so a horde cannot flood the phone */
  const GAP = { hit: 0.04, kill: 0.06, hurt: 0.15, take: 0.03, throw: 0.05, eat: 0.08, bark: 0.1, yelp: 0.1 };
  S.play = function (kind, v) {
    if (!ac || !g || ac.state !== 'running' || !S.on) return false;
    const now = ac.currentTime, t = now + 0.02;
    if (GAP[kind] && last[kind] && now - last[kind] < GAP[kind]) return false;
    last[kind] = now;
    switch (kind) {
      case 'hit': strike(t, R(1500, 2800), R(0.2, 0.35), 0.01); pluck(t, R(220, 280), 0.09, 0.09); break;
      case 'kill': strike(t, R(900, 1800), R(0.4, 0.7), 0.016); pluck(t, 392, 0.08, 0.16); pluck(t + 0.045, 293.66, 0.06, 0.2); break;
      case 'hurt': strike(t, R(500, 900), 0.6, 0.03); pluck(t, 220, 0.14, 0.25); pluck(t, 233.08, 0.1, 0.25); break;
      case 'throw': strike(t, R(3200, 4200), 0.12, 0.02); break;
      case 'miss': strike(t, R(700, 1000), 0.1, 0.02); break;
      case 'take':
        if (now - stepAt > 0.6) step = 0; else if (now - stepAt < 0.35) step = Math.min(STEP.length - 1, step + 1);
        stepAt = now; pluck(t, STEP[step], 0.07, 0.22); break;
      case 'eat': strike(t, R(600, 900), 0.2, 0.03); strike(t + 0.09, R(500, 800), 0.16, 0.03); break;
      case 'bark': pluck(t, R(300, 360), 0.1, 0.07); strike(t, R(900, 1300), 0.25, 0.012); break;
      case 'yelp': pluck(t, R(700, 900), 0.08, 0.12); break;
      case 'bond': bell(t, 659.26, 0.11, 1.6, 0.012); bell(t + 0.17, 987.77, 0.09, 2.1, 0.012); bell(t + 0.34, 1318.51, 0.07, 2.6, 0.012); bell(t, 164.81, 0.06, 2.4, 0.04); break;
      case 'idea': bell(t, 659.26, 0.11, 1.6, 0.012); bell(t + 0.17, 987.77, 0.09, 2.1, 0.012); break;
      case 'first': bell(t, 587.33, 0.07, 1.3, 0.04); break;
      case 'bright': pluck(t, 784, 0.1, 0.4); pluck(t + 0.05, 1174.7, 0.06, 0.45); break;
      case 'born': pluck(t, 880, 0.06, 0.3); pluck(t + 0.08, 1174.66, 0.05, 0.3); pluck(t + 0.16, 1318.51, 0.05, 0.4); break;
      case 'bred': pluck(t, 233.08, 0.09, 0.5); pluck(t + 0.12, 174.61, 0.09, 0.7); break;
      case 'lost': bell(t, 293.66, 0.08, 1.8, 0.03); bell(t + 0.25, 220, 0.08, 2.4, 0.03); break;
      case 'howl': howl(t, v || R(380, 520), 0.06); break;
      case 'season': bell(t, 493.88, 0.07, 2.2, 0.05); bell(t + 0.3, 659.26, 0.06, 2.6, 0.05); break;
      case 'end': bell(t, 329.63, 0.1, 3, 0.05); bell(t + 0.4, 246.94, 0.1, 3.4, 0.05); bell(t + 0.8, 164.81, 0.12, 4, 0.05); break;
      default: pluck(t, 587.33, 0.09, 0.25);
    }
    return true;
  };

  S.toggle = function () {
    S.on = !S.on;
    try { localStorage.setItem(KEY, S.on ? 'on' : 'off'); } catch (e) { /* private mode */ }
    if (S.on) { unlock(); if (g) g.master.gain.setTargetAtTime(0.8, ac.currentTime, 0.05); if (ac) { const p = ac.resume(); if (p && p.then) p.then(() => S.play('pluck')); } }
    else {
      if (quiet) quiet.pause();
      try { if (navigator.audioSession) navigator.audioSession.type = 'auto'; } catch (e) { /* not there */ }
      if (g) g.master.gain.setTargetAtTime(0, ac.currentTime, 0.04);
      if (ac) setTimeout(() => { if (!S.on) ac.suspend(); }, 250);
    }
    return S.on;
  };
  S.info = () => ({ on: S.on, state: ac ? ac.state : 'none', built: !!g, tension: S.tension, fire: S.fire });

  for (const k of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(k, unlock, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => {
    if (!ac) return;
    if (document.hidden) { if (quiet) quiet.pause(); ac.suspend(); }
    else if (S.on) { session(); const p = ac.resume(); if (p && p.catch) p.catch(() => {}); }
  });
})(typeof globalThis !== 'undefined' ? (globalThis.EV = globalThis.EV || {}) : (window.EV = window.EV || {}));
