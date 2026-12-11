/* The paper over the valley: what the hand holds, what the year is doing, what the wolves are becoming;
   and the cards before the year and after it. Plain DOM in Eden's paper and ink. */
(function (EV) {
  'use strict';
  const D = EV.D, U = (EV.ui = { on: {} });
  const $ = id => document.getElementById(id);
  const cache = {};
  let news, hint, actB, over, newsN = 0, fearT = 0, fearCtx = null;
  const coarse = () => window.matchMedia && window.matchMedia('(pointer:coarse)').matches;
  const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const set = (id, html) => { if (cache[id] !== html) { cache[id] = html; $(id).innerHTML = html; } };
  const clock = t => { t = Math.max(0, t | 0); return ((t / 60) | 0) + ':' + ('0' + (t % 60)).slice(-2); };
  const f2 = v => (Math.round(v * 100) / 100).toFixed(2);

  U.init = function (on) {
    U.on = on || {};
    news = $('news'); hint = $('hint'); actB = $('act'); over = $('overlay');
    $('hud').innerHTML =
      '<div class="card vit"><div id="h-hp"></div><div class="meat" id="h-meat"></div><i class="bar" id="h-belly"><b></b></i></div>' +
      '<div class="card yr"><div id="h-season"></div><i class="bar" id="h-year"><b></b></i></div>' +
      '<div class="card pop"><div class="row">Pack <b id="h-pack">0</b> · Wild <b id="h-wild">0</b></div><canvas id="h-fear" width="44" height="11"></canvas><small>bold · the wild · shy</small></div>' +
      '<div class="btns"><button id="h-pause" type="button" title="Pause (P)">II</button><button id="h-snd" type="button" title="Sound (M)">♪</button></div>';
    fearCtx = $('h-fear').getContext('2d');
    $('h-pause').onclick = () => U.on.pause && U.on.pause();
    $('h-snd').onclick = () => { if (U.on.sound) U.sound(U.on.sound()); };
    actB.onclick = e => { e.preventDefault(); if (U.on.act) U.on.act(); };
    if (EV.sound) U.sound(EV.sound.on);
  };
  U.sound = on => { const b = $('h-snd'); if (b) { b.textContent = on ? '♪' : '–'; b.style.opacity = on ? 1 : 0.6; } };
  U.reset = function () { newsN = 0; news.innerHTML = ''; fearT = 0; for (const k in cache) delete cache[k]; };

  /* how the wild wolves' Fear is spread, pale for bold and dark for shy, with a line where their fear is as long as the spear */
  function fearStrip(W) {
    const c = fearCtx, n = 11, bins = new Array(n).fill(0);
    let max = 1;
    for (const a of W.wolves) if (!a.dead && !a.dog) { const i = Math.min(n - 1, (a.F * n) | 0); bins[i]++; if (bins[i] > max) max = bins[i]; }
    c.clearRect(0, 0, 44, 11);
    for (let i = 0; i < n; i++) {
      if (!bins[i]) continue;
      const h = Math.max(1, Math.round(bins[i] / max * 10)), rgb = EV.view.coatRGB((i + 0.5) / n, 0.1);
      c.fillStyle = '#2a1c16'; c.fillRect(i * 4, 11 - h - 1, 4, h + 1);
      c.fillStyle = 'rgb(' + rgb + ')'; c.fillRect(i * 4, 11 - h, 3, h);
    }
    const fr = (W.reach - 30) / 200;
    c.fillStyle = '#b8342a'; c.fillRect(Math.round(Math.max(0, Math.min(1, fr)) * 43), 0, 1, 11);
  }

  U.update = function (W, dt, M) {
    if (!W) return;
    const P = W.player, st = W.stats;
    set('h-hp', '♥'.repeat(Math.max(0, P.hp)) + '<i>' + '♥'.repeat(Math.max(0, P.hpMax - P.hp)) + '</i>');
    set('h-meat', '<u class="on"></u>'.repeat(P.pouch) + '<u></u>'.repeat(Math.max(0, P.pouchMax - P.pouch)) + '<small>' + (P.pouch ? 'meat' : 'no meat') + '</small>');
    const belly = $('h-belly'), hungry = P.pouch <= 0;
    belly.className = 'bar' + (hungry ? ' bad' : '');
    belly.firstChild.style.width = Math.round(Math.max(0, Math.min(1, P.eatT / (hungry ? D.player.starveEvery : D.player.eatEvery))) * 100) + '%';
    const se = D.SEASONS[W.season];
    set('h-season', esc(se.name) + ' <small><span class="wide">· year ' + W.year + ' </span>· ' + clock(D.YEAR - W.t) + '<span class="wide"> to the thaw</span></small>');
    $('h-year').firstChild.style.left = 'calc(' + (Math.min(1, W.t / D.YEAR) * 100).toFixed(1) + '% - 1px)';
    if (st) { set('h-pack', st.pack.n + (st.pups ? '<small style="display:inline">+' + st.pups + '</small>' : '')); set('h-wild', String(st.wild.n)); }
    fearT -= dt;
    if (fearT <= 0) { fearT = 0.5; fearStrip(W); }

    /* what the valley says */
    while (newsN < W.news.length) {
      const it = W.news[newsN++], d = document.createElement('div');
      d.className = it.kind || ''; d.textContent = it.text; news.appendChild(d);
      while (news.children.length > 3) news.removeChild(news.firstChild);
      setTimeout(() => d.classList.add('out'), 5200); setTimeout(() => { if (d.parentNode) d.parentNode.removeChild(d); }, 5900);
    }
    if (newsN > W.news.length) newsN = W.news.length;

    /* what the one tap would do now */
    const moving = Math.hypot(P.vx, P.vy) > 6, key = coarse() ? '' : ' (Space)';
    let label, tip, cls = '';
    if (P.sitting) { label = 'Fire'; cls = 'fire'; tip = P.pouch > 1 ? 'Kneeling: what eats here is yours. Walk to stand.' : 'Kneeling: what lies by the fire burns. Walk to stand.'; }
    else if (moving) { label = 'Drop meat'; tip = P.pouch ? 'Tap' + key + ': drop a portion behind you' : 'No meat to drop'; }
    else { label = 'Kneel'; tip = 'Tap' + key + ': kneel and light a fire'; }
    if (cache.act !== label) { cache.act = label; actB.textContent = label; actB.className = cls; }
    if (cache.hint !== tip) { cache.hint = tip; hint.textContent = tip; }
    hint.style.opacity = W.t < 150 || P.sitting ? 0.9 : 0;
  };

  /* ---------- cards ---------- */
  function card(html) { over.innerHTML = '<div class="modal">' + html + '</div>'; over.classList.add('on'); document.body.classList.add('card'); return over.firstChild; }
  U.hide = function () { over.classList.remove('on'); over.innerHTML = ''; document.body.classList.remove('card', 'intro'); };

  const CREDIT = '<p class="cr">Art from Eden. The oaks, tall trees, pines, bushes, rocks, grass and logs are cropped and recoloured from Yar\'s <a href="https://opengameart.org/content/isometric-64x64-outside-tileset" target="_blank" rel="noopener">Isometric 64x64 Outside Tileset</a>, <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC-BY 3.0</a>.</p>';

  U.start = function (go, pct) {
    const m = card(
      '<h1>Evolution</h1><p>A year among wolves. Nothing here comes from a clock: every wolf after the first is the pup of two wolves that ate.</p>' +
      '<div class="laws">Who kills, eats.<br>Who eats, breeds.<br>What eats at your fire is yours.</div>' +
      '<ul><li><b>Walk</b>: drag anywhere, or WASD. The spear throws itself at whatever wild thing stands inside the ring.</li>' +
      '<li><b>Tap while walking</b> (Space): drop a portion of meat. A wolf eats it instead of you.</li>' +
      '<li><b>Tap while still</b>: kneel and light a fire. The spear is down. Meat heals you, feeds your dogs, and burns what lies near to bones.</li>' +
      '<li>A wolf takes meat lying farther from you than its fear. Hunger eats the fear. So the bold ones feed first, and breed first.</li>' +
      '<li>You eat too. An empty pouch starves you. The wolves are the danger, and the winter larder.</li></ul>' +
      '<p>Pale coats are bold. Dark coats are shy. Watch which ones you leave alive.</p>' +
      '<div class="row"><button class="go" id="c-go" type="button">' + (pct === undefined || pct >= 1 ? 'Begin the year' : 'Loading…') + '</button></div>' + CREDIT);
    const b = m.querySelector('#c-go');
    b.onclick = () => { if (b.textContent !== 'Loading…') go(); };
    return b;
  };

  U.pause = function (resume, W) {
    const m = card('<h1>Resting</h1><p>' + esc(D.SEASONS[W.season].name) + ', year ' + W.year + '. ' + clock(D.YEAR - W.t) + ' to the thaw.</p>' +
      '<p>Drag or WASD to walk. Tap or Space: drop meat while walking, kneel while still. P pauses, M mutes.</p>' +
      '<div class="row"><button class="go" id="c-go" type="button">Go on</button></div>' + CREDIT);
    m.querySelector('#c-go').onclick = resume;
  };

  const word = (v, lo, hi) => (v < 0.4 ? lo : v > 0.6 ? hi : '');
  function chart(cv, hist) {
    const c = cv.getContext('2d'), w = (cv.width = 360), h = (cv.height = 64);
    if (!hist.length) return;
    let max = 10; for (const r of hist) max = Math.max(max, r.wn, r.pn);
    const X = t => 2 + t / D.YEAR * (w - 4), Y = n => h - 3 - n / max * (h - 8);
    for (let i = 1; i < 4; i++) { c.fillStyle = 'rgba(59,43,31,.25)'; c.fillRect(Math.round(X(D.SEASONS[i].from)), 0, 1, h); }
    for (let i = 0; i < hist.length; i++) {
      const r = hist[i], x = Math.round(X(r.t)), x1 = Math.round(X(r.t + 5)) + 1, y = Math.round(Y(r.wn));
      c.fillStyle = 'rgb(' + EV.view.coatRGB(r.wn ? r.wF : 0.5, 0.1) + ')'; c.fillRect(x, y, x1 - x, h - 2 - y);
      c.fillStyle = '#2a1c16'; c.fillRect(x, y, x1 - x, 1);
      c.fillStyle = '#d99a1c'; c.fillRect(x, Math.round(Y(r.pn)), x1 - x, 2);
    }
    c.fillStyle = '#3b2b1f'; c.font = '9px ui-monospace,Menlo,Consolas,monospace'; c.fillText('wild, to ' + max, 4, 10);
  }

  U.end = function (sum, first, next, again) {
    const T = sum.tally, R = T.raised, why = sum.why, se = D.SEASONS.filter(s => sum.t >= s.from).pop();
    const head = why === 'thaw' ? 'The thaw' : why === 'starved' ? 'You starved' : 'The wolves had you';
    const lead = why === 'thaw' ? 'You saw the year out. The rabbits are up again.' : why === 'starved' ? 'There was nothing left to kill, or nothing you could reach.' : 'What bit you has eaten. It will breed.';
    const row = (a, b) => '<tr><td>' + a + '</td><td>' + b + '</td></tr>';
    const w0 = first, w1 = sum.wild;
    const drift = (k, lo, hi) => { if (!w1.n || !w0 || !w0.n) return ''; const d = w1[k] - w0[k]; return row(k === 'F' ? 'Fear' : k === 'S' ? 'Size' : k === 'V' ? 'Speed' : 'Litter', f2(w0[k]) + ' → ' + f2(w1[k]) + (Math.abs(d) >= 0.03 ? ' ' + (d < 0 ? lo : hi) : '')); };
    let dogs = '';
    for (const d of sum.dogs.slice(0, 8)) {
      const words = [word(d.F, 'bold', 'shy'), word(d.S, 'small', 'big'), word(d.V, 'slow', 'quick')].filter(Boolean).join(', ');
      dogs += '<li><span class="swatch" style="background:rgb(' + EV.view.coatRGB(d.F, d.H) + ')"></span><b>' + esc(d.name) + '</b>' + (words ? ': ' + words : '') + (d.kills ? ' · ' + d.kills + ' kills' : '') + '</li>';
    }
    const m = card(
      '<h1>' + head + '</h1><p>Year ' + sum.year + '. ' + lead + ' You lived ' + clock(sum.t) + ' of ' + clock(D.YEAR) + ', into ' + se.name.toLowerCase() + '.</p>' +
      '<h2>The year in wolves</h2><canvas id="c-chart"></canvas><small>Wild wolves through the year, coloured by their fear; the gold line is your pack.</small>' +
      '<h2>How they were raised</h2><table>' +
      row('Pups raised on meat you left lying', Math.round(R.left)) + row('Pups raised on a bite of you', Math.round(R.bite)) + row('Pups raised on their own hunting', Math.round(R.own)) + row('Pups raised on their own dead', Math.round(R.kin)) + '</table>' +
      '<h2>What they became</h2><table>' + (w1.n ? drift('F', 'bolder', 'shyer') + drift('S', 'smaller', 'bigger') + drift('V', 'slower', 'quicker') + drift('L', 'fewer pups', 'more pups') : row('No wild wolf is left', '')) + '</table>' +
      '<h2>You</h2><table>' + row('Wolves speared', T.kills) + row('Killed by your dogs', T.dogKills) + row('Times bitten', T.bitten) + row('Portions burnt at the fire', T.burnt) +
      row('Wolves that ate at your fire', T.bonded) + row('Pups born to the pack', T.born) + row('Throwbacks gone wild', T.throwbacks) + row('Dogs lost', T.dogsKilled + T.lostDogs) + '</table>' +
      (dogs ? '<h2>Your dogs</h2><ul>' + dogs + '</ul>' : '') +
      '<div class="row"><button class="go" id="c-next" type="button">Next year</button><button id="c-again" type="button">This year again</button></div>' +
      '<small>Next year\'s wolves are founded by the ones left alive' + (sum.dogs.length ? ', and two dogs cross the pass with you' : '') + '.</small>');
    chart(m.querySelector('#c-chart'), sum.hist);
    m.querySelector('#c-next').onclick = next;
    m.querySelector('#c-again').onclick = again;
  };
})(window.EV = window.EV || {});
