(function () {
  'use strict';
  var root = document.documentElement, $ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  root.classList.remove('no-js');
  var mqStill = matchMedia('(prefers-reduced-motion: reduce)'), mqDark = matchMedia('(prefers-color-scheme: dark)');
  var paused = false;
  try { paused = localStorage.getItem('motion') === 'off'; } catch (e) {}
  var still = function () { return paused || mqStill.matches; };
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  var mix = function (a, b, t) { return a + (b - a) * t; };
  var rgb = function (h) { var n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
  var lerp = function (a, b, t) { a = rgb(a); b = rgb(b); return 'rgb(' + a.map(function (v, i) { return Math.round(mix(v, b[i], t)); }) + ')'; };
  var rnd = function (s) { return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; };

  /* ---------- phase: the last [data-phase] block whose top has passed mid-screen decides ---------- */
  var blocks = $('main [data-phase]');
  function setPhase() {
    var p = 'dusk';
    blocks.forEach(function (b) { if (b.getBoundingClientRect().top < innerHeight * .55) p = b.dataset.phase; });
    if (mqDark.matches) p = 'night';
    if (root.dataset.phase !== p) root.dataset.phase = p;
  }

  /* ---------- canvas plumbing: draw only what is on screen ---------- */
  var scenes = [];
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { scenes.forEach(function (s) { if (s.el === e.target) { s.on = e.isIntersecting; if (s.on) s.dirty = true; } }); });
  }, { rootMargin: '80px' });
  function scene(el, draw) {
    var s = { el: el, ctx: el.getContext('2d'), draw: draw, on: false, dirty: true, w: 0, h: 0, px: .5, py: .5, st: {}, live: true };
    var host = el.parentElement;
    host.addEventListener('pointermove', function (e) { var r = el.getBoundingClientRect(); s.px = (e.clientX - r.left) / r.width; s.py = (e.clientY - r.top) / r.height; s.dirty = true; });
    new ResizeObserver(function () {
      var d = Math.min(devicePixelRatio || 1, 2); s.w = el.clientWidth; s.h = el.clientHeight;
      el.width = s.w * d; el.height = s.h * d; s.ctx.setTransform(d, 0, 0, d, 0, 0); s.st = {}; s.dirty = true;
    }).observe(el);
    scenes.push(s); io.observe(el); return s;
  }
  var clock = 4, last = 0;
  function frame(now) {
    var dt = Math.min(.05, (now - last) / 1000); last = now;
    if (!still()) clock += dt;
    if (kin) kin(still() ? 0 : dt);
    scenes.forEach(function (s) { if (s.on && s.w && (s.dirty || !still())) { s.dirty = false; s.draw(s.ctx, s.w, s.h, clock, s); } });
    requestAnimationFrame(frame);
  }

  /* ---------- sky ---------- */
  var night = 0;
  function sky(c, w, h, t, s) {
    var want = root.dataset.phase === 'night' ? 1 : 0, r = s.el.getBoundingClientRect();
    s.n = s.n == null || still() ? want : s.n + (want - s.n) * .07;
    var n = s.n, rise = s.el.dataset.sky === 'rise';
    var go = rise ? 1 - clamp((innerHeight - r.top) / Math.min(h, innerHeight) - .25, 0, 1) : clamp(-r.top / (h * .75), 0, 1);
    s.go = s.go == null || still() ? go : s.go + (go - s.go) * .12;
    var hz = h * (s.el.dataset.horizon ? +s.el.dataset.horizon : .78), i;
    var g = c.createLinearGradient(0, 0, 0, hz);
    var ground = getComputedStyle(root).getPropertyValue('--ground').trim() || '#f1e9fb';
    if (rise) { g.addColorStop(0, ground); g.addColorStop(.45, lerp('#e3c8f3', '#2a1050', n)); g.addColorStop(1, lerp('#ffbfa6', '#7a1f74', n)); }
    else { g.addColorStop(0, lerp('#cdbbf2', '#0b0420', n)); g.addColorStop(.55, lerp('#f0bfe0', '#2a1050', n)); g.addColorStop(1, lerp('#ffc9a8', '#7a1f74', n)); }
    c.fillStyle = g; c.fillRect(0, 0, w, hz + 1);
    if (!s.st.stars) { var q = rnd(7); s.st.stars = []; for (i = 0; i < w * h / 7000; i++) s.st.stars.push([q() * w, q() * hz * .9, q() * 1.3 + .3, q() * 6.3]); }
    if (n > .02) { c.fillStyle = '#f3e8ff'; s.st.stars.forEach(function (a) { c.globalAlpha = n * (.5 + .4 * Math.sin(t * 1.4 + a[3])); c.fillRect(a[0], a[1], a[2] * 1.4, a[2] * 1.4); }); c.globalAlpha = 1; }
    // sun
    var R = Math.min(w * .34, hz * .52), x = w * (w < 760 ? .68 : .73) + (s.px - .5) * 18, y = hz - R * .5 + s.go * R * 1.7;
    c.save(); c.beginPath(); c.rect(0, 0, w, hz); c.clip();
    var sg = c.createLinearGradient(0, y - R, 0, y + R); sg.addColorStop(0, lerp('#ffbe6b', '#d8407f', n)); sg.addColorStop(1, lerp('#ff4f8b', '#7d1c80', n));
    c.save(); c.beginPath(); c.arc(x, y, R, 0, 6.2832); c.fillStyle = sg; c.fill(); c.clip(); c.fillStyle = g;
    for (i = 0; i < 8; i++) { var f = (i + (t * .12) % 1) / 8; c.fillRect(x - R, y - R * .1 + f * R * 1.1, 2 * R, 1 + f * R * .085); }
    c.restore();
    (s.st.met || []).forEach(function (m) { var a = t - m[2]; if (a > 1 || a < 0) return; var hx = m[0] - a * 620, hy = m[1] + a * 330, tg = c.createLinearGradient(hx, hy, hx + 130, hy - 69); tg.addColorStop(0, '#fff'); tg.addColorStop(1, 'rgba(255,255,255,0)'); c.strokeStyle = tg; c.lineWidth = 2.5; c.globalAlpha = 1 - a; c.beginPath(); c.moveTo(hx, hy); c.lineTo(hx + 130, hy - 69); c.stroke(); c.globalAlpha = 1; });
    c.restore();
    // floor, fading into the page colour
    var fl = c.createLinearGradient(0, hz, 0, h); fl.addColorStop(0, lerp('#efc4e4', '#3a1260', n)); fl.addColorStop(1, ground);
    c.fillStyle = fl; c.fillRect(0, hz, w, h - hz);
    c.strokeStyle = lerp('#b8459f', '#ff4fb0', n); c.lineWidth = 1;
    var D = h - hz, dr = (t * .35) % 1;
    for (i = 0; i < 16; i++) { var z = i + 1 - dr, py = hz + D * 1.25 / (z * .6 + .4) - D * 1.25 / 10; if (py > hz && py < h) { c.globalAlpha = .75 * (1 - (py - hz) / D); c.beginPath(); c.moveTo(0, py); c.lineTo(w, py); c.stroke(); } }
    var lg = c.createLinearGradient(0, hz, 0, h); lg.addColorStop(0, lerp('#b8459f', '#ff4fb0', n)); lg.addColorStop(1, 'rgba(184,69,159,0)'); c.strokeStyle = lg; c.globalAlpha = .6;
    for (i = -18; i <= 18; i++) { c.beginPath(); c.moveTo(w / 2 + i * w * .035, hz); c.lineTo(w / 2 + i * w * .17, h); c.stroke(); }
    c.globalAlpha = 1;
  }
  $('canvas[data-sky]').forEach(function (el) {
    var s = scene(el, sky);
    addEventListener('scroll', function () { s.dirty = true; }, { passive: true });
    new MutationObserver(function () { s.dirty = true; }).observe(root, { attributes: true, attributeFilter: ['data-phase'] });
    el.parentElement.addEventListener('click', function (e) {
      if (still() || e.target.closest('a,button') || String(getSelection())) return;
      var r = el.getBoundingClientRect(); (s.st.met = (s.st.met || []).slice(-4)).push([e.clientX - r.left, e.clientY - r.top, clock]);
    });
  });

  /* ---------- the name: letters near the pointer widen, the rest give way, the line stays the same length ---------- */
  var kin = null, name = document.querySelector('.name');
  if (name) {
    var lines = $('span', name).map(function (sp) {
      var tx = sp.textContent; sp.textContent = '';
      return tx.split('').map(function (ch) { var i = document.createElement('i'); i.textContent = ch; sp.appendChild(i); return { el: i, w: 100 }; });
    });
    var mx = null, t0 = 0;
    document.querySelector('.hero').addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse') mx = e.clientX / innerWidth; });
    document.querySelector('.hero').addEventListener('pointerleave', function () { mx = null; });
    kin = function (dt) {
      if (scrollY > innerHeight) return;
      t0 += dt;
      var intro = dt && t0 < 2.6 ? t0 / 2.6 * 1.5 - .25 : null, at = mx != null ? mx : intro;
      lines.forEach(function (L) {
        var k = L.map(function (o, i) { var p = (i + .5) / L.length; return at == null || !dt ? 0 : Math.exp(-Math.pow((p - at) * 4.2, 2)); });
        var m = k.reduce(function (a, b) { return a + b; }, 0) / L.length;
        L.forEach(function (o, i) {
          var to = clamp(100 + (k[i] - m) * 62, 62, 125);
          o.w += (to - o.w) * .14; var v = o.w.toFixed(1) + '%'; if (o.v !== v) { o.v = v; o.el.style.fontStretch = v; }
        });
      });
    };
  }

  /* ---------- drawn pictures ---------- */
  var ART = {
    radar: function (c, w, h, t, s) {
      c.fillStyle = '#150a2e'; c.fillRect(0, 0, w, h);
      var ox = w / 2, oy = h * .94, R = Math.min(h * .84, w * .56), A = 1.05, i, sw = Math.sin(t * .9) * A;
      c.strokeStyle = 'rgba(205,187,242,.35)'; c.lineWidth = 1;
      for (i = 1; i <= 5; i++) { c.beginPath(); c.arc(ox, oy, R * i / 5, -Math.PI / 2 - A, -Math.PI / 2 + A); c.stroke(); }
      for (i = -3; i <= 3; i++) { var a = -Math.PI / 2 + i * A / 3; c.beginPath(); c.moveTo(ox, oy); c.lineTo(ox + Math.cos(a) * R, oy + Math.sin(a) * R); c.stroke(); }
      for (i = 0; i < 26; i++) { var b = -Math.PI / 2 + sw - Math.cos(t * .9 || 0) * i * .013; c.strokeStyle = 'rgba(255,79,139,' + (.5 * (1 - i / 26)) + ')'; c.lineWidth = 3; c.beginPath(); c.moveTo(ox, oy); c.lineTo(ox + Math.cos(b) * R, oy + Math.sin(b) * R); c.stroke(); }
      var T = [[.55, .3, 0], [.8, .21, 2], [.36, .37, 4]], q = rnd(11);
      T.forEach(function (m) {
        var an = Math.sin(t * m[1] + m[2]) * .72, rr = R * (m[0] + .08 * Math.sin(t * .5 + m[2])), hit = Math.exp(-Math.pow((sw - an) * 3, 2));
        for (var j = 0; j < 22; j++) { var x = ox + Math.sin(an) * rr + (q() + q() - 1) * R * .065, y = oy - Math.cos(an) * rr + (q() + q() - 1) * R * .065; c.globalAlpha = .4 + .6 * hit; c.fillStyle = j % 3 ? '#ffbe6b' : '#fff'; var z = 1.5 + q() * 2.5; c.beginPath(); c.arc(x, y, z, 0, 7); c.fill(); }
      }); c.globalAlpha = 1;
    }
  };

  /* ---------- camera glasses: a rendered turntable. It plays by itself; dragging scrubs it. ---------- */
  var vids = [];
  var vio = new IntersectionObserver(function (es) { es.forEach(function (e) { vids.forEach(function (o) { if (o.el === e.target) { o.on = e.isIntersecting; o.run(); } }); }); });
  function turntable(v) {
    var held = false, x0 = 0, at = 0, moved = 0, want = null, box = v.parentElement, dlgBox = v.closest('dialog');
    var o = { el: v, on: false, run: function () { if (o.on && !held && !still() && !box.classList.contains('folded')) { var p = v.play(); if (p) p.catch(function () {}); } else v.pause(); } };
    var seek = function () { if (want != null && !v.seeking && v.readyState > 0) { v.currentTime = want; want = null; } };
    var ready = function () { box.classList.add('ready'); };
    vids.push(o); vio.observe(v); v.muted = true;
    v.addEventListener('playing', ready); v.addEventListener('seeked', ready); v.addEventListener('seeked', seek); v.addEventListener('loadeddata', seek);
    v.addEventListener('pointerdown', function (e) { held = true; moved = 0; x0 = e.clientX; at = v.currentTime; v.pause(); if (!v.readyState) v.load(); });
    addEventListener('pointermove', function (e) { if (!held) return; var dx = e.clientX - x0, D = v.duration || 14; moved = Math.max(moved, Math.abs(dx)); want = (((at + dx / v.clientWidth * D * .6) % D) + D) % D; seek(); });
    var up = function () { if (held) { held = false; setTimeout(o.run, 500); } }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
    v.addEventListener('click', function (e) { if (moved > 8) { e.preventDefault(); e.stopPropagation(); } moved = 0; });
    if (!dlgBox) return;
    v.tabIndex = 0;
    v.addEventListener('keydown', function (e) { var d = e.key === 'ArrowRight' ? .5 : e.key === 'ArrowLeft' ? -.5 : 0; if (!d) return; e.preventDefault(); v.pause(); if (!v.readyState) v.load(); var D = v.duration || 14; want = (v.currentTime + d + D) % D; seek(); });
    var fb = dlgBox.querySelector('.fold'); if (!fb) return; var f = document.createElement('video');
    f.muted = true; f.playsInline = true; f.className = 'foldv'; f.preload = 'none'; f.src = 'img/glasses-fold.mp4'; box.appendChild(f);
    fb.addEventListener('click', function () {
      if (box.classList.contains('folded')) { box.classList.remove('folded'); fb.textContent = 'Fold the arms'; o.run(); return; }
      fb.textContent = 'Open the arms'; dlgBox.scrollTo({ top: 0, behavior: still() ? 'auto' : 'smooth' }); f.currentTime = 0;
      f.play().then(function () { box.classList.add('folded'); if (mqStill.matches) f.currentTime = f.duration; o.run(); }).catch(function () {});
    });
  }
  function arts(c) { $('canvas[data-art]', c).forEach(function (el) { scene(el, ART[el.dataset.art]); }); $('video.spinv', c).forEach(turntable); }
  arts(document);

  /* ---------- home: project run ---------- */
  var run = document.querySelector('.run');
  if (run) {
    var row = run.querySelector('.run-row'), span = 0;
    var fit = function () {
      var pin = innerWidth > 820 && innerHeight > 560 && !still();
      run.classList.toggle('pinned', pin); row.style.transform = ''; run.style.height = '';
      if (pin) { span = row.scrollWidth - innerWidth; run.style.height = innerHeight + span + 'px'; slide(); }
    };
    var slide = function () { if (run.classList.contains('pinned')) row.style.transform = 'translate3d(' + -clamp(-run.getBoundingClientRect().top, 0, span) + 'px,0,0)'; };
    addEventListener('scroll', slide, { passive: true }); addEventListener('resize', fit); fit();
    row.addEventListener('focusin', function (e) {
      if (!run.classList.contains('pinned')) return; var li = e.target.closest('li'); if (!li || !e.target.matches(':focus-visible')) return;
      run.querySelector('.run-view').scrollLeft = 0; scrollTo(0, run.offsetTop + clamp(li.offsetLeft - innerWidth * .05, 0, span));
    });
    if (document.fonts) document.fonts.ready.then(fit);
  }

  /* ---------- projects: filter and detail ---------- */
  var swap = function (fn) { if (document.startViewTransition && !still()) return document.startViewTransition(fn); fn(); return null; };
  var wall = document.querySelector('.wall');
  if (wall) {
    var items = $('.wall > li'), all = items.concat($('.also > li'));
    $('.filter button').forEach(function (b) {
      b.addEventListener('click', function () {
        swap(function () {
          $('.filter button').forEach(function (o) { o.setAttribute('aria-pressed', o === b); });
          all.forEach(function (li) { li.hidden = b.dataset.f !== 'all' && li.dataset.tags.split(' ').indexOf(b.dataset.f) < 0; });
          wall.classList.toggle('few', b.dataset.f !== 'all'); $('.alsobox').forEach(function (x) { x.hidden = !$('.also > li:not([hidden])').length; }); wall.hidden = !$('.wall > li:not([hidden])').length;
        });
      });
    });
    var dlg = document.createElement('dialog'), from = null; document.body.appendChild(dlg); dlg.setAttribute('aria-labelledby', 'dt');
    var fill = function (li) {
      dlg.innerHTML = '<button class="close">Close</button><div class="picbox"></div><div class="body"><h2 id="dt"></h2></div>';
      dlg.querySelector('.picbox').appendChild(li.querySelector('.pic').cloneNode(true));
      dlg.querySelector('h2').textContent = li.querySelector('h3 .t').textContent;
      var m = li.querySelector('.more').cloneNode(true); m.className = 'prose'; m.style.marginTop = '1.25rem'; dlg.querySelector('.body').appendChild(m);
      dlg.querySelector('.close').onclick = shut; arts(dlg);
    };
    var open = function (li, push) {
      from = li; var pic = li.querySelector('.pic'); pic.style.viewTransitionName = 'shot';
      swap(function () { pic.style.viewTransitionName = ''; fill(li); dlg.showModal(); dlg.scrollTop = 0; dlg.querySelector('.pic').style.viewTransitionName = 'shot'; document.body.style.overflow = 'hidden'; });
      if (push) history.replaceState(null, '', '#' + li.id);
    };
    var shut = function () {
      var pic = from.querySelector('.pic');
      var v = swap(function () { var keep = function (s) { return !dlg.contains(s.el); }; scenes = scenes.filter(keep); vids = vids.filter(keep); dlg.close(); dlg.innerHTML = ''; pic.style.viewTransitionName = 'shot'; document.body.style.overflow = ''; });
      if (v) v.finished.then(function () { pic.style.viewTransitionName = ''; }); else pic.style.viewTransitionName = '';
      history.replaceState(null, '', location.pathname); from.querySelector('.tile').focus({ preventScroll: true });
    };
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); shut(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) shut(); });
    items.forEach(function (li) { li.querySelector('.tile').addEventListener('click', function () { open(li, true); }); });
    var fromHash = function () { var li = items.filter(function (x) { return '#' + x.id === location.hash; })[0]; if (li && !dlg.open) { li.scrollIntoView({ block: 'center' }); open(li); } };
    addEventListener('hashchange', fromHash); fromHash();
  }

  /* ---------- masthead, footer ---------- */
  var mast = document.querySelector('.mast'), menu = document.querySelector('.menu');
  menu.addEventListener('click', function () { var o = mast.classList.toggle('open'); menu.setAttribute('aria-expanded', o); menu.textContent = o ? 'Close' : 'Menu'; document.body.style.overflow = o ? 'hidden' : ''; });
  addEventListener('keydown', function (e) { if (e.key === 'Escape' && mast.classList.contains('open')) { menu.click(); menu.focus(); } });
  $('.mast li a').forEach(function (a) { a.addEventListener('click', function () { if (mast.classList.contains('open')) menu.click(); }); });
  var mb = document.querySelector('.motion'), label = function () { mb.textContent = paused ? 'Play animation' : 'Pause animation'; };
  if (mqStill.matches) mb.hidden = true;
  label();
  mb.addEventListener('click', function () { paused = !paused; try { localStorage.setItem('motion', paused ? 'off' : 'on'); } catch (e) {} label(); scenes.forEach(function (s) { s.dirty = true; }); vids.forEach(function (o) { o.run(); }); if (run) { var y = mb.getBoundingClientRect().top; fit(); scrollBy(0, mb.getBoundingClientRect().top - y); } });
  $('.year').forEach(function (y) { y.textContent = new Date().getFullYear(); });
  var onScroll = function () { setPhase(); mast.classList.toggle('solid', scrollY > 40); };
  addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onScroll); mqDark.addEventListener('change', onScroll); onScroll();
  requestAnimationFrame(frame);
})();
