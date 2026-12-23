// The Life spread: a workout the fox shows move by move, and a pile of photos to shuffle and flip.
(function () {
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var OUT = 'cubic-bezier(0.23, 1, 0.32, 1)', INOUT = 'cubic-bezier(0.77, 0, 0.175, 1)';
  function rand(a, b) { return a + Math.random() * (b - a); }

  /* ---------- Workout ---------- */
  var gym = document.querySelector('.gym');
  if (gym) (function () {
    // [translateY, rotate, scaleX, scaleY] per step
    var MOVES = {
      rope: { steps: [[0, 0, 1.05, .95], [-34, 0, .97, 1.04], [0, 0, 1.05, .95]], ms: 420, times: 6 },
      box: { steps: [[0, 0, 1.06, .92], [-26, -7, .97, 1.05], [-6, 3, 1, 1], [0, 0, 1.06, .92]], ms: 820, times: 3 },
      kettlebell: { steps: [[0, 7, 1.04, .95], [-6, -9, .98, 1.04], [0, 7, 1.04, .95]], ms: 860, times: 3 },
      rings: { steps: [[0, -11, 1, 1], [-5, 11, 1, 1], [0, -11, 1, 1]], ms: 1050, times: 3, origin: '50% 0' },
      medal: { steps: [[0, 0, 1.05, .94], [-22, -4, .98, 1.04], [0, 0, 1.05, .94], [-22, 4, .98, 1.04], [0, 0, 1, 1]], ms: 900, times: 2 }
    };
    var ticks = Array.prototype.slice.call(gym.querySelectorAll('.tick'));
    var foxes = {}, score = gym.querySelector('.gym__score'), stage = gym.querySelector('.gym__stage');
    var move = null, later = 0;
    stage.querySelectorAll('[data-fox]').forEach(function (f) { foxes[f.dataset.fox] = f; });

    function show(name) {
      clearTimeout(later);
      if (move) { move.cancel(); move = null; }
      Object.keys(foxes).forEach(function (k) { foxes[k].classList.toggle('is-on', k === name); });
      var m = MOVES[name], fox = foxes[name];
      if (!m || reduce.matches) return;
      fox.style.transformOrigin = m.origin || '50% 100%';
      move = fox.animate(m.steps.map(function (s) {
        return { transform: 'translateY(' + s[0] + 'px) rotate(' + s[1] + 'deg) scale(' + s[2] + ',' + s[3] + ')', easing: 'cubic-bezier(.37, 0, .63, 1)' };
      }), { duration: m.ms, iterations: m.times });
    }
    function stars() {
      if (reduce.matches) return;
      for (var i = 0; i < 12; i++) {
        var s = document.createElement('i'), a = Math.PI * 2 * i / 12, r = rand(80, 120);
        s.className = 'puff puff--star'; s.textContent = '\u2605'; s.setAttribute('aria-hidden', 'true');
        s.style.color = ['var(--blush)', 'var(--pistachio)', '#f2b33d'][i % 3];
        stage.appendChild(s);
        s.animate([
          { transform: 'translate(-50%,-50%) scale(.5)', opacity: 0 },
          { opacity: 1, offset: .15 },
          { transform: 'translate(' + Math.cos(a) * r + 'px,' + (Math.sin(a) * r - 10) + 'px) rotate(' + rand(-90, 90) + 'deg)', opacity: 0 }
        ], { duration: rand(1000, 1500), easing: OUT, fill: 'both' }).onfinish = s.remove.bind(s);
      }
    }
    function count() {
      var n = ticks.filter(function (b) { return b.getAttribute('aria-checked') === 'true'; }).length;
      score.textContent = n === ticks.length ? 'all done, medal time!' : n + ' of ' + ticks.length + ' done';
      return n;
    }
    ticks.forEach(function (b) {
      b.addEventListener('click', function () {
        var on = b.getAttribute('aria-checked') !== 'true';
        b.setAttribute('aria-checked', String(on));
        var n = count();
        if (!on) return show(n ? b.dataset.move : 'flex');
        show(b.dataset.move);
        if (n === ticks.length) later = setTimeout(function () { show('medal'); stars(); }, reduce.matches ? 0 : 1500);
      });
    });
  })();

  /* ---------- Photo pile ---------- */
  var pile = document.querySelector('.pile');
  if (pile) (function () {
    var REST = [[0, 0, -3], [9, 5, 4.5], [-10, 7, -8], [6, -7, 8], [-5, -4, -12]];   // x, y, angle by depth
    var cards = Array.prototype.slice.call(pile.querySelectorAll('.snap'));
    var total = cards.length, order = cards.slice(), busy = false;
    var where = document.querySelector('.pile__count');

    function rest(card, depth) {
      var r = REST[depth % REST.length];
      return 'translate(' + r[0] + 'px,' + r[1] + 'px) rotate(' + r[2] + 'deg)';
    }
    function lay() {
      order.forEach(function (c, i) {
        c.style.zIndex = total - i;
        c.style.transform = rest(c, i);
        c.classList.toggle('is-top', i === 0);
        c.setAttribute('aria-hidden', String(i !== 0));
      });
      where.textContent = cards.indexOf(order[0]) + 1 + ' / ' + total;
    }
    function face(c, back) {
      c.classList.toggle('is-flipped', back);
      c.querySelector('.snap__front').setAttribute('aria-hidden', String(back));
      c.querySelector('.snap__back').setAttribute('aria-hidden', String(!back));
    }
    function flip() { if (!busy) face(order[0], !order[0].classList.contains('is-flipped')); }

    // The top photo slides off the pile, then goes in underneath.
    function next(dx, dy, from) {
      if (busy) return;
      var c = order[0];
      function under() { order.push(order.shift()); face(c, false); lay(); }
      if (reduce.matches) { c.classList.remove('is-held'); return under(); }
      busy = true;
      var len = Math.hypot(dx, dy) || 1, ox = dx / len * 330, oy = dy / len * 300, turn = dx < 0 ? -16 : 16;
      var away = 'translate(' + ox + 'px,' + oy + 'px) rotate(' + turn + 'deg)';
      c.animate([{ transform: from || rest(c, 0) }, { transform: away }], { duration: 260, easing: OUT, fill: 'forwards' }).onfinish = function () {
        var out = this;
        c.classList.remove('is-held');
        c.style.transition = 'none';
        under();
        c.animate([{ transform: away }, { transform: rest(c, total - 1) }], { duration: 380, easing: INOUT }).onfinish = function () { c.style.transition = ''; busy = false; };
        out.cancel();
      };
    }

    cards.forEach(function (c) {
      var id = null, sx = 0, sy = 0, k = 1, dx = 0, dy = 0, moved = false, lastX = 0, lastY = 0, lastT = 0, vx = 0, vy = 0, at = '';
      c.querySelectorAll('img').forEach(function (i) { i.draggable = false; });
      face(c, false);
      c.addEventListener('pointerdown', function (e) {
        if (busy || id !== null || e.button || c !== order[0]) return;
        e.preventDefault();
        id = e.pointerId;
        c.setPointerCapture(id);
        k = pile.getBoundingClientRect().width / pile.offsetWidth || 1;
        sx = lastX = e.clientX; sy = lastY = e.clientY; lastT = e.timeStamp;
        dx = dy = vx = vy = 0; moved = false;
      });
      c.addEventListener('pointermove', function (e) {
        if (e.pointerId !== id) return;
        dx = (e.clientX - sx) / k; dy = (e.clientY - sy) / k;
        if (!moved && Math.hypot(dx, dy) < 6) return;
        moved = true;
        c.classList.add('is-held');
        var dt = Math.max(1, e.timeStamp - lastT);
        vx = (e.clientX - lastX) / k / dt; vy = (e.clientY - lastY) / k / dt;
        lastX = e.clientX; lastY = e.clientY; lastT = e.timeStamp;
        at = 'translate(' + dx + 'px,' + dy + 'px) rotate(' + (REST[0][2] + dx * .05) + 'deg)';
        c.style.transform = at;
      });
      function end(e) {
        if (e.pointerId !== id) return;
        id = null;
        if (!moved) { if (e.type === 'pointerup') flip(); return; }
        if (e.type === 'pointerup' && (Math.hypot(dx, dy) > 110 || Math.hypot(vx, vy) > .5)) return next(dx, dy, at);
        c.classList.remove('is-held');
        c.style.transform = rest(c, 0);
      }
      c.addEventListener('pointerup', end);
      c.addEventListener('pointercancel', end);
    });
    document.querySelector('[data-pile="flip"]').addEventListener('click', flip);
    document.querySelector('[data-pile="next"]').addEventListener('click', function () { next(1, -.12); });
    lay();
  })();
})();
