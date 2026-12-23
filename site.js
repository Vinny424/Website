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

  /* ---------- a rendered turntable. It plays by itself; dragging scrubs it. ---------- */
  var vids = [];
  var vio = new IntersectionObserver(function (es) { es.forEach(function (e) { vids.forEach(function (o) { if (o.el === e.target) { o.on = e.isIntersecting; o.run(); } }); }); });
  function turntable(v) {
    var held = false, x0 = 0, at = 0, moved = 0, want = null, box = v.parentElement, dlgBox = v.closest('dialog');
    var o = { el: v, on: false, run: function () { if (o.on && !held && !still()) { var p = v.play(); if (p) p.catch(function () {}); } else v.pause(); } };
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
  }
  /* the Get Off My Lawn title drops in when it scrolls into view; without motion it just stands there */
  var lio = new IntersectionObserver(function (es) { es.forEach(function (e) { if (!e.isIntersecting) e.target.classList.remove('go'); else if (!still()) e.target.classList.add('go'); }); }, { threshold: .35 });
  function lawns(c) { $('.lawnt', c).forEach(function (el) { el.classList.remove('go'); lio.observe(el); }); }
  lawns();
  function arts(c) { $('canvas[data-art]', c).forEach(function (el) { scene(el, ART[el.dataset.art]); }); $('video.spinv', c).forEach(turntable); }
  arts(document);

  /* ---------- home: the OpenBCI headset, drawn live. It turns by itself; dragging turns and tilts it. ---------- */
  var H3 = null, VS = 'attribute vec3 p,n;uniform vec4 v;uniform vec2 s;varying vec3 N;vec3 eye(vec3 q){q=vec3(q.x*v.x-q.y*v.y,q.x*v.y+q.y*v.x,q.z);return vec3(q.x,q.z*v.z+q.y*v.w,q.y*v.z-q.z*v.w);}' +
    'void main(){vec3 q=eye(p*163.835);q.y+=27.;N=eye(n);float w=1.+q.z/520.;gl_Position=vec4(q.x*s.x,q.y*s.y,q.z/400.*w,w);}',
    FS = 'precision mediump float;varying vec3 N;uniform vec3 c;void main(){vec3 n=normalize(N);if(n.z>0.)n=-n;' +
    'float d=max(dot(n,normalize(vec3(-.45,.75,-.6))),0.),e=max(dot(n,normalize(vec3(.8,.15,-.35))),0.),r=pow(max(dot(n,normalize(vec3(-.3,.55,-1.))),0.),28.),f=pow(1.+n.z,3.);' +
    'gl_FragColor=vec4(c*(.55+.95*d)+vec3(1.,.31,.55)*e*.2+vec3(1.,.8,.62)*r*.5+vec3(.8,.73,.95)*f*.3,1.);}';
  function headset(box) {
    var cv = box.querySelector('canvas'), gl = null, draw = null, yaw = .8, tilt = .3, vy = 0, vt = 0, held = false, moved = 0, px = 0, py = 0, on = false, raf = 0, last = 0, link = box.closest('a');
    function build(b) {
      gl = cv.getContext('webgl', { antialias: true, alpha: true }); if (!gl) return;
      var sh = function (t, x) { var q = gl.createShader(t); gl.shaderSource(q, x); gl.compileShader(q); gl.attachShader(pr, q); }, pr = gl.createProgram();
      sh(gl.VERTEX_SHADER, VS); sh(gl.FRAGMENT_SHADER, FS); gl.bindAttribLocation(pr, 0, 'p'); gl.bindAttribLocation(pr, 1, 'n'); gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
      gl.useProgram(pr); gl.enable(gl.DEPTH_TEST); gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.clearColor(0, 0, 0, 0);
      var put = function (t, d) { var x = gl.createBuffer(); gl.bindBuffer(t, x); gl.bufferData(t, d, gl.STATIC_DRAW); return x; };
      var n = new DataView(b).getUint32(0, true), o = 4 + n, A = gl.ARRAY_BUFFER, E = gl.ELEMENT_ARRAY_BUFFER;
      var parts = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))).map(function (m) {
        var at = o, P = { p: put(A, new Int16Array(b, o, m[1] * 4)), n: put(A, new Int8Array(b, o += m[1] * 8, m[1] * 4)), f: put(E, new Uint16Array(b, o += m[1] * 4, m[2])), k: m[2], c: m[0][0] === 'f' ? [.16, .1, .28] : m[0][0] === 'n' ? [.34, .18, .56] : [.86, .12, .4] };
        o += m[2] * 2; o += (4 - (o - at) % 4) % 4; return P;
      });
      var U = {}; ['v', 's', 'c'].forEach(function (k) { U[k] = gl.getUniformLocation(pr, k); });
      draw = function () {
        var d = Math.min(devicePixelRatio || 1, 2), w = Math.round(cv.clientWidth * d), h = Math.round(cv.clientHeight * d); if (!w || !h) return;
        if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
        gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.uniform4f(U.v, Math.cos(yaw), Math.sin(yaw), Math.cos(tilt), Math.sin(tilt)); gl.uniform2f(U.s, 2 / 300, 2 / 300 * w / h);
        parts.forEach(function (P) {
          gl.uniform3fv(U.c, P.c); gl.bindBuffer(A, P.p); gl.vertexAttribPointer(0, 3, gl.SHORT, true, 8, 0); gl.bindBuffer(A, P.n); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 4, 0);
          gl.bindBuffer(E, P.f); gl.drawElements(gl.TRIANGLES, P.k, gl.UNSIGNED_SHORT, 0);
        });
      };
      draw(); box.classList.add('ready'); wake();
    }
    function step(t) {
      raf = 0; var dt = Math.min(.05, (t - last) / 1000 || 0); last = t;
      if (!held) {
        var f = Math.exp(-dt * 3); vy *= f; vt *= f; if (still()) vy = vt = 0;
        yaw += (vy + (still() ? 0 : .42)) * dt; tilt = clamp(tilt + vt * dt, -.35, 1.35);
        if (!still()) tilt += (.3 - tilt) * (1 - Math.exp(-dt * .5));
      }
      draw(); if (on && !held && !still()) wake();
    }
    function wake() { if (draw && on && !raf) { raf = requestAnimationFrame(step); } }
    function load() {
      if (H3) return;
      if (!window.DecompressionStream) return;
      H3 = fetch('img/headset.bin.gz').then(function (r) { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(function (b) {
        var m = new Uint8Array(b, 0, 2); /* some hosts unpack .gz on the way */
        return m[0] === 31 && m[1] === 139 ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b;
      }).then(build).catch(function () {});
    }
    new IntersectionObserver(function (es) { if (es[0].isIntersecting) load(); }, { rootMargin: '600px 1200px' }).observe(box);
    new IntersectionObserver(function (es) { on = es[0].isIntersecting; last = performance.now(); wake(); }).observe(cv);
    vids.push({ el: cv, run: wake }); addEventListener('resize', wake);
    cv.addEventListener('webglcontextlost', function () { draw = null; box.classList.remove('ready'); });
    cv.addEventListener('pointerdown', function (e) { if (e.button || !draw) return; held = true; moved = 0; vy = vt = 0; px = e.clientX; py = e.clientY; last = e.timeStamp; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', function (e) {
      if (!held) return; var k = 3.6 / cv.clientWidth, dx = (e.clientX - px) * k, dy = e.pointerType === 'touch' ? 0 : (e.clientY - py) * k, dt = Math.max(.008, (e.timeStamp - last) / 1000);
      moved += Math.abs(e.clientX - px) + Math.abs(e.clientY - py); px = e.clientX; py = e.clientY; last = e.timeStamp;
      yaw += dx; tilt = clamp(tilt + dy, -.35, 1.35); vy = mix(vy, clamp(dx / dt, -8, 8), .5); vt = mix(vt, clamp(dy / dt, -5, 5), .5); wake();
    });
    var up = function (e) { if (!held) return; held = false; if (e.timeStamp - last > 90) vy = vt = 0; last = performance.now(); wake(); };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    if (link) { link.addEventListener('dragstart', function (e) { e.preventDefault(); }); link.addEventListener('click', function (e) { if (moved > 8) e.preventDefault(); moved = 0; }); }
  }
  $('.rig').forEach(headset);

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
      dlg.querySelector('.close').onclick = shut; arts(dlg); lawns(dlg);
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
  mb.addEventListener('click', function () { paused = !paused; try { localStorage.setItem('motion', paused ? 'off' : 'on'); } catch (e) {} label(); $('.lawnt').forEach(function (el) { el.classList.toggle('go', !paused); }); scenes.forEach(function (s) { s.dirty = true; }); vids.forEach(function (o) { o.run(); }); if (run) { var y = mb.getBoundingClientRect().top; fit(); scrollBy(0, mb.getBoundingClientRect().top - y); } });
  $('.year').forEach(function (y) { y.textContent = new Date().getFullYear(); });
  var onScroll = function () { setPhase(); mast.classList.toggle('solid', scrollY > 40); };
  addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onScroll); mqDark.addEventListener('change', onScroll); onScroll();
  requestAnimationFrame(frame);
})();
