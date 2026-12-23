// Photos and stickers in the notebook behave like real paper.
//
//   data-hang="x y"          photo held by one tape: swings around that point
//   data-hinge="x1 y1 x2 y2" photo held by two tapes: tilts around the line between them
//   data-sticker="gesture"   sticker: drag it anywhere on its page, hover or tap to play its gesture,
//                            double-click to send it back
//
// Points are in page pixels (590×820). The inner element keeps its design transform; everything
// here is applied to the .rot wrapper, and the settled state is exactly the original layout.
(function () {
  var notebook = document.querySelector('.notebook');
  if (!notebook || !window.PointerEvent) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var PAGE_W = 590, PAGE_H = 820, EDGE = 34;
  var OUT = 'cubic-bezier(0.23, 1, 0.32, 1)', INOUT = 'cubic-bezier(0.77, 0, 0.175, 1)';
  var items = [], raf = 0, last = 0;

  // Whole-body moves around the sticker's feet: [translateY, rotate, scaleX, scaleY] per step.
  var GESTURES = {
    lift: { ms: 1500, steps: [[0, 0, 1, 1], [5, 0, 1.07, .9], [-9, 0, .96, 1.08], [5, 0, 1.07, .9], [-9, 0, .96, 1.08], [0, 0, 1, 1]] },
    bob: { ms: 1700, steps: [[0, 0, 1, 1], [2, -5, 1.02, .97], [0, 5, 1, 1], [2, -5, 1.02, .97], [0, 5, 1, 1], [0, 0, 1, 1]], glyph: '\u266A' },
    sip: { ms: 1500, steps: [[0, 0, 1, 1], [-2, -10, 1, 1.03], [-2, -11, 1, 1.03], [0, 3, 1.02, .98], [0, 0, 1, 1]] },
    nod: { ms: 1100, steps: [[0, 0, 1, 1], [3, 4, 1.03, .96], [-3, -4, .98, 1.03], [2, 2, 1.02, .98], [0, 0, 1, 1]] },
    beat: { ms: 1200, steps: [[0, 0, 1, 1], [0, 0, 1.1, 1.1], [0, 0, 1, 1], [0, 0, 1.13, 1.13], [0, 0, 1, 1]], glyph: '\u2665' },
    wiggle: { ms: 900, steps: [[0, 0, 1, 1], [0, -7, 1.04, 1.04], [0, 6, 1.04, 1.04], [0, -3, 1.02, 1.02], [0, 0, 1, 1]] }
  };

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function rand(a, b) { return a + Math.random() * (b - a); }

  // Pointer position in the pixels of the page the item lies on.
  function local(it, e) {
    var r = it.page.getBoundingClientRect(), k = r.width / it.page.offsetWidth || 1;
    return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k };
  }

  function wake() {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  function frame(now) {
    var dt = Math.min((now - last) / 1000, .032), busy = false;
    last = now;
    items.forEach(function (it) { if (it.awake) { it.awake = it.step(dt); busy = busy || it.awake; } });
    raf = busy ? requestAnimationFrame(frame) : 0;
  }
  function stir(it) { it.awake = true; wake(); }

  function item(el, attr) {
    var body = el.firstElementChild;
    var it = {
      el: el, body: body, page: el.parentNode, awake: false,
      left: parseFloat(el.style.left), top: parseFloat(el.style.top),
      w: parseFloat(el.style.width), h: parseFloat(el.style.height),
      nums: (el.getAttribute(attr) || '').split(' ').map(Number)
    };
    body.classList.add('is-loose');
    body.querySelectorAll('img').forEach(function (i) { i.draggable = false; });
    items.push(it);
    return it;
  }

  // Shared press handling: down / move / up with pointer capture.
  function grab(it, on) {
    var id = null;
    it.body.addEventListener('pointerdown', function (e) {
      if (e.button || id !== null) return;
      e.preventDefault();
      id = e.pointerId;
      it.body.setPointerCapture(id);
      it.held = true;
      it.body.classList.add('is-held');
      on.down(local(it, e));
    });
    it.body.addEventListener('pointermove', function (e) {
      if (it.held && e.pointerId !== id) return;
      on.move(local(it, e), e);
    });
    function end(e) {
      if (e.pointerId !== id) return;
      id = null;
      it.held = false;
      it.body.classList.remove('is-held');
      on.up();
    }
    it.body.addEventListener('pointerup', end);
    it.body.addEventListener('pointercancel', end);
  }

  /* ---------- Photo on one tape: a pendulum ---------- */
  notebook.querySelectorAll('[data-hang]').forEach(function (el) {
    var it = item(el, 'data-hang'), px = it.nums[0], py = it.nums[1];
    var a = 0, v = 0, target = 0, from = null, prev = null, prevT = 0;
    el.style.transformOrigin = (px - it.left) + 'px ' + (py - it.top) + 'px';

    it.step = function (dt) {
      var k = it.held ? 190 : 52, c = it.held ? 20 : 2.3;
      v += ((it.held ? target : 0) - a) * k * dt;
      v *= Math.exp(-c * dt);
      a += v * dt;
      if (!it.held && Math.abs(a) < .02 && Math.abs(v) < .1) { a = v = 0; el.style.transform = ''; return false; }
      el.style.transform = 'rotate(' + a.toFixed(3) + 'deg)';
      return true;
    };
    it.idle = function () { v += rand(9, 15) * (Math.random() < .5 ? -1 : 1); stir(it); };

    grab(it, {
      down: function (p) { from = { x: p.x - px, y: p.y - py, a: a }; target = a; if (!reduce.matches) stir(it); },
      move: function (p, e) {
        if (reduce.matches) return;
        var rx = p.x - px, ry = p.y - py;
        if (it.held) {
          var d = Math.atan2(from.x * ry - from.y * rx, from.x * rx + from.y * ry) * 180 / Math.PI;
          d = from.a + d * Math.min(1, Math.hypot(from.x, from.y) / 90);
          target = 26 * Math.tanh(d / 26);                       // the tape only gives so much
        } else if (e.pointerType === 'mouse') {                  // brushing past pushes the photo
          if (prev && e.timeStamp - prevT < 80) {
            var push = (rx * (p.y - prev.y) - ry * (p.x - prev.x)) / Math.max(rx * rx + ry * ry, 14000);
            v = clamp(v + push * 95, -55, 55);
          }
          prev = p; prevT = e.timeStamp;
        }
        stir(it);
      },
      up: function () { prev = null; if (!reduce.matches) stir(it); }
    });
  });

  /* ---------- Photo on two tapes: the corner under the cursor lifts ---------- */
  notebook.querySelectorAll('[data-hinge]').forEach(function (el) {
    var it = item(el, 'data-hinge'), n = it.nums;
    var len = Math.hypot(n[2] - n[0], n[3] - n[1]), ux = (n[2] - n[0]) / len, uy = (n[3] - n[1]) / len;
    var mx = (n[0] + n[2]) / 2, my = (n[1] + n[3]) / 2;
    var a = 0, v = 0, target = 0, side = 0;
    el.style.transformOrigin = (mx - it.left) + 'px ' + (my - it.top) + 'px';

    it.step = function (dt) {
      v += (target - a) * 120 * dt;
      v *= Math.exp(-11 * dt);
      a += v * dt;
      if (!target && Math.abs(a) < .02 && Math.abs(v) < .1) { a = v = 0; el.style.transform = ''; return false; }
      el.style.transform = 'perspective(900px) rotate3d(' + ux.toFixed(4) + ',' + uy.toFixed(4) + ',0,' + a.toFixed(3) + 'deg)';
      return Math.abs(target - a) > .02 || Math.abs(v) > .1;
    };
    it.idle = function () { v += rand(35, 50) * (Math.random() < .5 ? -1 : 1); stir(it); };
    function aim() { target = side * (it.held ? 26 : 13); stir(it); }
    function rest() { side = 0; aim(); }

    grab(it, {
      down: function (p) { this.move(p, { pointerType: 'mouse' }); },
      move: function (p, e) {
        if (reduce.matches || (!it.held && e.pointerType !== 'mouse')) return;
        side = clamp((ux * (p.y - my) - uy * (p.x - mx)) / 130, -1, 1);
        aim();
      },
      up: function () { if (it.body.matches(':hover')) aim(); else rest(); }
    });
    it.body.addEventListener('pointerleave', function () { if (!it.held) rest(); });
    it.body.addEventListener('pointerup', function (e) { if (e.pointerType !== 'mouse') rest(); });
  });

  /* ---------- Stickers ---------- */
  notebook.querySelectorAll('[data-sticker]').forEach(function (el) {
    var it = item(el, 'data-sticker'), g = GESTURES[el.getAttribute('data-sticker')] || GESTURES.wiggle;
    var x = 0, y = 0, tx = 0, ty = 0, lean = 0, lv = 0, size = 1;
    var from = null, moved = false, playing = null;
    var cx = it.left + it.w / 2, cy = it.top + it.h / 2;
    el.style.transformOrigin = '50% 82%';

    it.step = function (dt) {
      var f = 1 - Math.exp(-(it.held ? 26 : 9) * dt), ox = x;
      x += (tx - x) * f; y += (ty - y) * f;
      var carried = it.held && moved;
      // the sticker trails behind the hand and swings when it stops
      lv += (clamp((x - ox) / dt * .022, -20, 20) - lean) * 130 * dt;
      lv *= Math.exp(-9 * dt);
      lean += lv * dt;
      size += ((carried ? 1.1 : 1) - size) * (1 - Math.exp(-18 * dt));
      var still = !it.held && Math.abs(tx - x) + Math.abs(ty - y) < .05 && Math.abs(lean) < .03 && Math.abs(lv) < .2 && Math.abs(size - 1) < .002;
      if (still) { x = tx; y = ty; lean = lv = 0; size = 1; }
      el.style.translate = x || y ? x.toFixed(2) + 'px ' + y.toFixed(2) + 'px' : '';
      el.style.transform = still ? '' : 'rotate(' + lean.toFixed(2) + 'deg) scale(' + size.toFixed(4) + ')';
      return !still;
    };
    // Reduced motion: the sticker still follows the hand, just without the physics.
    function place() {
      if (!reduce.matches) return stir(it);
      x = tx; y = ty;
      el.style.translate = x + 'px ' + y + 'px';
    }

    function play() {
      if (reduce.matches || playing || it.held) return;
      playing = el.animate(g.steps.map(function (s) {
        return { translate: '0 ' + s[0] + 'px', rotate: s[1] + 'deg', scale: s[2] + ' ' + s[3], easing: INOUT };
      }), { duration: g.ms, composite: 'add' });
      playing.onfinish = playing.oncancel = function () { playing = null; };
      if (g.glyph) for (var i = 0; i < 3; i++) puff(i);
    }
    function puff(i) {
      var s = document.createElement('i');
      s.className = 'puff'; s.textContent = g.glyph; s.setAttribute('aria-hidden', 'true');
      s.style.left = cx + x + rand(-18, 18) + 'px';
      s.style.top = cy + y - it.h * .34 + 'px';
      it.page.appendChild(s);
      var dx = rand(-26, 26), r = rand(-24, 24);
      s.animate([
        { transform: 'translate(-50%,-50%) scale(.6)', opacity: 0 },
        { opacity: 1, offset: .2 },
        { transform: 'translate(calc(-50% + ' + dx + 'px),-' + rand(56, 84) + 'px) rotate(' + r + 'deg)', opacity: 0 }
      ], { duration: 1300, delay: i * 260, easing: OUT, fill: 'both' }).onfinish = function () { s.remove(); };
    }
    it.idle = play;

    grab(it, {
      down: function (p) { from = { x: p.x - tx, y: p.y - ty, px: p.x, py: p.y }; moved = false; },
      move: function (p) {
        if (!it.held) return;
        if (!moved && Math.hypot(p.x - from.px, p.y - from.py) < 5) return;
        if (!moved) { moved = true; if (playing) playing.cancel(); el.style.zIndex = 3; }
        tx = clamp(p.x - from.x, EDGE - cx, PAGE_W - EDGE - cx);
        ty = clamp(p.y - from.y, EDGE - cy, PAGE_H - EDGE - cy);
        place();
      },
      up: function () {
        if (!moved) return play();
        place();
        if (!reduce.matches) {                                   // pressed back onto the paper
          el.animate([{ scale: '1' }, { scale: '1.05 .93', offset: .35 }, { scale: '1' }], { duration: 260, easing: OUT });
        }
      }
    });
    it.body.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse' && !e.buttons) play(); });
    it.body.addEventListener('dblclick', function () { tx = ty = 0; if (playing) playing.cancel(); place(); });
  });

  /* ---------- Now and then something stirs by itself ---------- */
  var lastOne = null;
  (function idle() {
    setTimeout(function () {
      if (!document.hidden && !reduce.matches && !notebook.querySelector('.curl, .is-held')) {
        var free = items.filter(function (it) { return it !== lastOne && !it.awake && !it.page.closest('[hidden]'); });
        if (free.length) { lastOne = free[Math.floor(Math.random() * free.length)]; lastOne.idle(); }
      }
      idle();
    }, rand(5000, 9000));
  })();
})();
