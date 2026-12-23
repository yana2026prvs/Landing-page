// The About spread: a toolbox with short notes, and a career trail the fox runs along.
(function () {
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- Toolbox ---------- */
  var tools = Array.prototype.slice.call(document.querySelectorAll('.tool'));
  var note = document.querySelector('.toolbox__note');
  tools.forEach(function (b) {
    b.addEventListener('click', function () {
      tools.forEach(function (t) { t.setAttribute('aria-pressed', String(t === b)); });
      note.textContent = b.dataset.note;
      if (reduce.matches) return;
      b.firstElementChild.animate([
        { transform: 'none' }, { transform: 'translateY(-7px) rotate(-7deg) scale(1.06)' },
        { transform: 'rotate(5deg) scale(1.03)' }, { transform: 'none' }
      ], { duration: 520, easing: 'ease-in-out' });
      note.animate([{ opacity: 0, transform: 'translateY(5px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
    });
  });

  /* ---------- Trail ---------- */
  var trail = document.querySelector('.trail');
  if (!trail) return;
  var NS = 'http://www.w3.org/2000/svg';
  var STOPS = [[128, 206], [440, 238], [122, 366], [446, 490]];     // points on the path, one per button
  var done = trail.querySelector('.trail__done'), fox = trail.querySelector('.trail__fox'), img = fox.firstElementChild;
  var buttons = Array.prototype.slice.call(trail.querySelectorAll('.stop'));
  var jobs = Array.prototype.slice.call(document.querySelectorAll('.job'));
  var len = done.getTotalLength(), pts = [], N = 500;
  for (var i = 0; i <= N; i++) { var q = done.getPointAtLength(len * i / N); pts.push([q.x, q.y]); }

  function nearest(x, y, lo, hi) {
    var best = lo, bd = Infinity;
    for (var i = lo; i <= hi; i++) {
      var d = Math.pow(pts[i][0] - x, 2) + Math.pow(pts[i][1] - y, 2);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  var marks = STOPS.map(function (s) { return nearest(s[0], s[1], 0, N) / N; });
  var dots = STOPS.map(function (s) {
    var c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', s[0]); c.setAttribute('cy', s[1]); c.setAttribute('r', 6.5);
    trail.querySelector('.trail__dots').appendChild(c);
    return c;
  });

  var at = marks[0], look = 1, raf = 0, current = 0;

  function place(t, running) {
    var i = Math.min(N, Math.max(0, t * N)), a = pts[Math.floor(i)], b = pts[Math.min(N, Math.floor(i) + 1)], f = i % 1;
    var x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f;
    if (Math.abs(t - at) > 1e-5) {
      var dx = (b[0] - a[0]) * (t > at ? 1 : -1);
      if (Math.abs(dx) > .4) look = dx > 0 ? 1 : -1;
    }
    at = t;
    var step = running ? t * len / 13 : 0;
    fox.style.transform = 'translate(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px)';
    img.style.transform = 'translateY(' + (-Math.abs(Math.sin(step)) * 7).toFixed(2) + 'px) rotate(' + (Math.sin(step) * 4).toFixed(2) + 'deg) scaleX(' + look + ')';
    done.style.strokeDasharray = (t * len).toFixed(1) + ' ' + (len + 10).toFixed(1);
    dots.forEach(function (d, k) { d.classList.toggle('is-past', marks[k] <= t + .004); });
  }
  function select(k) {
    if (k === current) return;
    current = k;
    buttons.forEach(function (b, i) { b.setAttribute('aria-pressed', String(i === k)); });
    jobs.forEach(function (j, i) { j.hidden = i !== k; });
    if (!reduce.matches) jobs[k].animate([{ opacity: 0, transform: 'translateY(8px) rotate(.6deg)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
  }
  function run(k) {
    cancelAnimationFrame(raf);
    select(k);
    var from = at, to = marks[k], dist = Math.abs(to - from) * len, t0 = performance.now();
    if (reduce.matches || dist < 1) return place(to, false);
    var ms = Math.min(1500, 350 + dist * 1.7);
    (function tick(now) {
      var p = Math.min(1, Math.max(0, (now - t0) / ms)), e = p < .5 ? 2 * p * p : 1 - Math.pow(2 - 2 * p, 2) / 2;
      place(from + (to - from) * e, p < 1);
      if (p < 1) raf = requestAnimationFrame(tick);
    })(t0);
  }
  buttons.forEach(function (b, k) { b.addEventListener('click', function () { run(k); }); });

  function closest() {
    return marks.reduce(function (best, m, k) { return Math.abs(m - at) < Math.abs(marks[best] - at) ? k : best; }, 0);
  }
  var id = null, gx = 0, gy = 0;
  function local(e) {
    var r = trail.getBoundingClientRect(), k = r.width / trail.offsetWidth || 1;
    return [(e.clientX - r.left) / k, (e.clientY - r.top) / k];
  }
  fox.addEventListener('pointerdown', function (e) {
    if (e.button || id !== null) return;
    e.preventDefault();
    cancelAnimationFrame(raf);
    id = e.pointerId;
    fox.setPointerCapture(id);
    fox.classList.add('is-held');
    var p = local(e), c = pts[Math.round(at * N)];
    gx = c[0] - p[0]; gy = c[1] - p[1];
  });
  fox.addEventListener('pointermove', function (e) {
    if (e.pointerId !== id) return;
    // only look along the nearby stretch, so the fox never jumps to another bend
    var p = local(e), i = Math.round(at * N);
    place(nearest(p[0] + gx, p[1] + gy, Math.max(0, i - 45), Math.min(N, i + 45)) / N, !reduce.matches);
    select(closest());
  });
  function drop(e) {
    if (e.pointerId !== id) return;
    id = null;
    fox.classList.remove('is-held');
    run(closest());
  }
  fox.addEventListener('pointerup', drop);
  fox.addEventListener('pointercancel', drop);
  place(at, false);
})();
