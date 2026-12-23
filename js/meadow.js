// Living meadow behind the notebook.
//
// The Figma background is split into layers (see tools/meadow/): sky (a fitted gradient),
// clouds, grass and eight butterfly cut-outs. A small shader drifts the clouds and moves wind
// through the grass; the butterflies are DOM elements whose wings fold along the body.
// The original picture stays underneath: it is what people see until the layers are ready,
// when WebGL is missing, and when they prefer reduced motion.
(function () {
  var DIR = 'assets/img/meadow/';
  var BG_W = 1632;              // design width, all speeds below are in these pixels
  var bg = document.querySelector('.bg');
  var notebook = document.querySelector('.notebook');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!bg || !notebook || !window.fetch || !window.createImageBitmap) return;

  // x, y: centre in the original picture; w: width (all fractions of the background).
  // ax: body line, tail then head, in fractions of the sprite. face: 1 = drawn facing right.
  // sky: butterfly stays above the hills. perch: likes to sit on the notebook cover.
  var FLOCK = [
    { id: 'A', x: .1800, y: .6455, w: .0788, ar: 1.2541, ax: [.388, .841, .553, .605], face: 1,  hz: 2.6 },
    { id: 'B', x: .6806, y: .2395, w: .0722, ar: 1.2093, ax: [.616, .839, .471, .592], face: -1, hz: 2.8, sky: true },
    { id: 'C', x: .2774, y: .3148, w: .0597, ar: 1.2028, ax: [.353, .826, .565, .659], face: 1,  hz: 3.1, sky: true },
    { id: 'E', x: .5066, y: .4355, w: .0396, ar: 1.1633, ax: [.376, .780, .499, .588], face: 1,  hz: 3.6, perch: true },
    { id: 'F', x: .2194, y: .8400, w: .0597, ar: 1.3030, ax: [.376, .883, .565, .613], face: 1,  hz: 3.0 },
    { id: 'G', x: .8010, y: .6337, w: .0611, ar: 1.4545, ax: [.631, .917, .471, .684], face: -1, hz: 3.0 },
    { id: 'H', x: .8460, y: .1005, w: .0427, ar: 1.2813, ax: [.576, .669, .471, .452], face: -1, hz: 3.5, sky: true },
    { id: 'D', x: .8825, y: .8365, w: .1719, ar: 1.2595, ax: [.631, .776, .501, .510], face: -1, hz: 1.3, near: true }
  ];

  var canvas, front, gl, loc = {}, flock = [];
  var ready = false, running = false, raf = 0, last = 0, clock = 0, quality = 1, slow = 0;
  var box = { x: 0, y: 0, w: 1, h: 1 }, book = box, unit = 1;
  var mouse = { x: -9999, y: -9999, vx: 0, vy: 0, seen: false };
  var wind = { x: 0, y: 0, vx: 0, vy: 0, u: .5, v: 1.5 };
  var par = { x: 0, y: 0 };
  var gather = null;

  /* ---------- Shader ---------- */
  var VERT = 'attribute vec2 p; varying vec2 uv; void main(){ uv = vec2(p.x*.5+.5, .5-p.y*.5); gl_Position = vec4(p,0.,1.); }';
  var FRAG = [
    'precision highp float;',
    'varying vec2 uv;',
    'uniform sampler2D ground, clouds, masks;',
    'uniform float t; uniform vec2 par, mouse, wind;',
    'float hash(vec2 p){ p = fract(p*vec2(123.34, 345.45)); p += dot(p, p+34.345); return fract(p.x*p.y); }',
    'float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);',
    '  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }',
    // sky gradient fitted to the original picture
    'vec3 sky(vec2 p){ float u=p.x, v=p.y;',
    '  return vec3(SKY_R, SKY_G, SKY_B); }',
    'float mask(vec2 p, float row){ return texture2D(masks, vec2(p.x, (clamp(p.y,.002,.998)+row)*.5)).r; }',
    'void main(){',
    '  vec2 base = (uv-.5)*.976+.5;',          // a little spare picture for parallax and sway
    '  float depth = smoothstep(.40, 1., base.y);',
    // clouds drift right; the strip is mirrored so it never shows a seam
    '  vec2 c = base - par*.0025;',
    '  c += (vec2(noise(c*5.+t*.03), noise(c*5.+7.-t*.025))-.5)*.010;',
    '  c.x = .01 + .98*abs(mod(c.x - t*.0032 + 1., 2.) - 1.);',
    '  vec3 col = mix(sky(base), texture2D(clouds, c).rgb, mask(c, 0.));',
    // grass: slow gusts rolling across, a finer sway inside them, and the cursor pushing it aside
    '  vec2 g = base - par*(.001 + .008*depth);',
    '  float gust = noise(vec2(g.x*3.2 - t*.42, g.y*5. + t*.05));',
    '  float fine = sin(g.x*62. + g.y*34. - t*2.1 + gust*5.) + .5*sin(g.x*121. - g.y*57. - t*3.0);',
    '  float amp = depth*(.35 + .65*depth)/1632.;',
    '  vec2 off = vec2(fine*(1.1+2.6*gust) + (gust-.5)*9., fine*.7)*amp;',
    '  vec2 m = (g-mouse)*vec2(1., .56); float near = exp(-dot(m,m)/.0042);',
    '  off += near*wind*(.35+.65*depth)/1632.;',
    '  g = clamp(g - off, .001, .999);',
    '  vec3 grass = texture2D(ground, g).rgb;',
    // cloud shadows and light travelling over the hills
    '  vec2 s = vec2(base.x*1.7 - t*.024, base.y*3.4);',
    '  float shade = noise(s)*.65 + noise(s*2.1+4.)*.35;',
    '  grass *= 1.07 - .24*smoothstep(.42, .72, shade);',
    '  grass += vec3(.10,.11,.02)*smoothstep(.62,.95,gust)*depth*grass.g;',
    '  col = mix(col, grass, mask(g, 1.));',
    '  gl_FragColor = vec4(col + (hash(uv*917.)-.5)/255., 1.);',
    '}'
  ].join('\n');

  function poly(c) {
    var term = ['1.', 'u', 'v', 'u*u', 'u*v', 'v*v', 'v*v*v', 'u*v*v'];
    return c.map(function (k, i) { return '(' + k.toFixed(5) + ')*' + term[i]; }).join('+');
  }
  FRAG = FRAG
    .replace('SKY_R', poly([.50393, -.57238, -.47327, .13196, 1.05984, 1.51294, .13509, -1.23401]))
    .replace('SKY_G', poly([.75350, -.32170, .24718, .08185, .23794, .29507, .10734, -.22104]))
    .replace('SKY_B', poly([.96186, -.18875, .25728, .05863, .05125, -.06164, -.24390, .16165]));

  function initGL(images) {
    gl = canvas.getContext('webgl', { alpha: false, antialias: false });
    if (!gl) return false;
    var prog = gl.createProgram();
    [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]].forEach(function (s) {
      var sh = gl.createShader(s[0]);
      gl.shaderSource(sh, s[1]); gl.compileShader(sh); gl.attachShader(prog, sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(sh));
    });
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var p = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    ['t', 'par', 'mouse', 'wind'].forEach(function (n) { loc[n] = gl.getUniformLocation(prog, n); });
    ['ground', 'clouds', 'masks'].forEach(function (n, i) {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, images[i]);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.uniform1i(gl.getUniformLocation(prog, n), i);
      images[i].close();
    });
    return true;
  }

  /* ---------- Butterflies ---------- */
  // Cut the sprite in two along the body line and fold each half towards that line.
  function build(spec) {
    var el = document.createElement('span'), turn = document.createElement('span');
    el.className = 'butterfly';
    el.style.width = spec.w * 100 + '%';
    turn.style.aspectRatio = spec.ar;
    var ar = spec.ar, a = spec.ax;
    var tx = a[0] * ar, ty = a[1], hx = a[2] * ar, hy = a[3];
    var len = Math.hypot(hx - tx, hy - ty), dx = (hx - tx) / len, dy = (hy - ty) / len;
    var wings = [1, -1].map(function (side) {
      var img = new Image(), nx = -dy * side, ny = dx * side;
      var pts = [[-4, -.004], [4, -.004], [4, 4], [-4, 4]].map(function (q) {
        return ((tx + dx * q[0] + nx * q[1]) / ar * 100).toFixed(2) + '% ' + ((ty + dy * q[0] + ny * q[1]) * 100).toFixed(2) + '%';
      });
      img.alt = ''; img.src = DIR + 'bf-' + spec.id + '.webp';
      img.style.clipPath = 'polygon(' + pts.join(',') + ')';
      img.style.transformOrigin = (a[0] + a[2]) * 50 + '% ' + (a[1] + a[3]) * 50 + '%';
      turn.appendChild(img);
      return img;
    });
    el.appendChild(turn);
    (spec.perch ? front : canvas.parentNode).appendChild(el);
    return {
      s: spec, el: el, turn: turn, wings: wings, theta: Math.atan2(dy, dx) * 180 / Math.PI + 90,
      x: spec.x * BG_W, y: spec.y * BG_W * 913 / 1632, vx: 0, vy: 0, tx: 0, ty: 0,
      dir: spec.face, look: spec.face, phase: 0, next: 0, sit: 0, seed: Math.random() * 99
    };
  }

  function rand(a, b) { return a + Math.random() * (b - a); }

  // Positions live in design pixels, relative to the background box.
  function toDesign(x, y) { return { x: (x - box.x) / unit, y: (y - box.y) / unit }; }

  // Mostly the open strips beside the notebook, where people can see them.
  function retarget(b) {
    var a = toDesign(0, 0), z = toDesign(window.innerWidth, window.innerHeight);
    var l = toDesign(book.x, book.y), r = toDesign(book.x + book.w, book.y + book.h);
    var pad = b.s.w * BG_W * .35, H = z.y - a.y;
    b.sit = 0;
    if (b.s.near) {
      b.tx = Math.min(b.s.x * BG_W, z.x - pad * .7) + rand(-55, 55);
      b.ty = Math.min(b.s.y * 913, z.y - pad * .6) + rand(-70, 30);
      b.next = clock + rand(3, 6);
      return;
    }
    if (b.s.perch && Math.random() < .6) {        // settle on a corner of the cover
      b.tx = Math.random() < .5 ? l.x + rand(6, 30) : l.x + rand(120, 260);
      b.ty = l.y - 6;
      b.sit = 1;
      b.next = clock + rand(10, 18);
      return;
    }
    var left = b.s.perch || Math.random() < .5;   // the front one keeps off the text
    if (!b.s.perch && Math.random() < .15) b.tx = rand(a.x + pad, z.x - pad);
    else if (left) b.tx = rand(a.x + pad * .6, Math.max(a.x + pad * .8, l.x - pad * .3));
    else b.tx = rand(Math.min(z.x - pad * .8, r.x + pad * .3), z.x - pad * .6);
    b.ty = a.y + (b.s.sky ? rand(.06, .52) : rand(.42, .9)) * H;
    b.next = clock + rand(4, 9);
  }

  function fly(b, dt) {
    if (clock > b.next) retarget(b);
    var m = toDesign(mouse.x, mouse.y), tx = b.tx, ty = b.ty;
    if (gather && !b.s.near) {
      var i = flock.indexOf(b), ang = i * 2.4 + clock * .9;
      tx = gather.x + Math.cos(ang) * (46 + i * 11); ty = gather.y + Math.sin(ang) * (34 + i * 8);
      b.sit = 0;
      if (clock > gather.until) { gather = null; flock.forEach(retarget); }
    } else {
      // too close: dart away from the cursor
      var ex = b.x - m.x, ey = b.y - m.y, d = Math.hypot(ex, ey) || 1, reach = b.s.near ? 150 : 105;
      if (mouse.seen && d < reach) {
        var f = (1 - d / reach) * (b.s.near ? 500 : 2600);
        b.vx += ex / d * f * dt; b.vy += (ey / d - .35) * f * dt;
        if (!b.s.near && b.next > clock + .5) { retarget(b); if (b.sit) { b.sit = 0; b.ty += 160; b.tx -= 60; } }
      }
    }
    var dx = tx - b.x, dy = ty - b.y, dist = Math.hypot(dx, dy) || 1;
    var landed = b.sit && dist < 5;
    var pull = Math.min(dist, 160) * (b.s.near ? .5 : 1.5);
    b.vx += dx / dist * pull * dt; b.vy += dy / dist * pull * dt;
    if (!b.sit || dist > 60) {                     // butterflies never fly straight
      b.vx += Math.sin(clock * 1.7 + b.seed) * 60 * dt * (b.s.near ? .3 : 1);
      b.vy += Math.cos(clock * 2.6 + b.seed * 2) * 95 * dt * (b.s.near ? .3 : 1);
    }
    var drag = Math.exp(-(b.sit && dist < 60 ? 3.2 : 1.15) * dt);
    b.vx *= drag; b.vy *= drag;
    b.x += b.vx * dt; b.y += b.vy * dt;

    var speed = Math.hypot(b.vx, b.vy);
    b.phase += dt * Math.PI * 2 * (landed ? .35 : b.s.hz * (.75 + Math.min(speed / 260, .9)));
    var beat = (1 - Math.cos(b.phase)) / 2;        // 0 open, 1 folded
    var fold = 1 - beat * (b.s.near ? .5 : .68);
    if (Math.abs(b.vx) > 14 && !landed && !b.s.near) b.dir = b.vx > 0 ? 1 : -1;
    b.look += (b.dir - b.look) * Math.min(1, dt * 7);
    var lift = landed ? 0 : (beat - .5) * -9 * (b.s.near ? 1.4 : 1);
    var tilt = Math.max(-16, Math.min(16, b.vy * .07)) * b.dir;
    b.el.style.transform = 'translate3d(' + (b.x * unit).toFixed(2) + 'px,' + ((b.y + lift) * unit).toFixed(2) + 'px,0) translate(-50%,-50%)';
    b.turn.style.transform = 'rotate(' + tilt.toFixed(2) + 'deg) scaleX(' + (b.look * b.s.face).toFixed(3) + ')';
    for (var w = 0; w < 2; w++) {
      b.wings[w].style.transform = 'rotate(' + b.theta + 'deg) scaleX(' + fold.toFixed(3) + ') rotate(' + -b.theta + 'deg)';
    }
  }

  /* ---------- Petals on click ---------- */
  var PETALS = ['#ffffff', '#fff6fb', '#ffd9e6', '#fbe48f'];
  function burst(x, y) {
    if (front.querySelectorAll('.petal').length > 60) return;
    for (var i = 0; i < 14; i++) {
      var p = document.createElement('i'), a = rand(0, Math.PI * 2), r = rand(40, 130) * unit, size = rand(8, 16) * unit;
      p.className = 'petal';
      p.style.cssText = 'left:' + x + 'px;top:' + y + 'px;width:' + size + 'px;height:' + size * .62 + 'px;background:' + PETALS[i % PETALS.length];
      front.appendChild(p);
      var mx = Math.cos(a) * r, my = Math.sin(a) * r * .7 - 50 * unit, spin = rand(-260, 260);
      p.animate([
        { transform: 'translate(-50%,-50%) scale(.2)', opacity: 1, easing: 'cubic-bezier(.16,1,.3,1)' },
        { transform: 'translate(' + mx + 'px,' + my + 'px) rotate(' + spin + 'deg)', opacity: 1, offset: .35, easing: 'ease-in-out' },
        { transform: 'translate(' + (mx + rand(30, 110) * unit) + 'px,' + (my + rand(90, 200) * unit) + 'px) rotate(' + spin * 2.2 + 'deg)', opacity: 0 }
      ], { duration: rand(1700, 2900), fill: 'forwards' }).onfinish = p.remove.bind(p);
    }
  }

  /* ---------- Loop ---------- */
  function measure() {
    var b = bg.getBoundingClientRect(), n = notebook.getBoundingClientRect();
    box = { x: b.left, y: b.top, w: b.width, h: b.height };
    book = { x: n.left, y: n.top, w: n.width, h: n.height };
    unit = b.width / BG_W;
    front.style.cssText = 'left:' + b.left + 'px;top:' + b.top + 'px;width:' + b.width + 'px;height:' + b.height + 'px';
    var scale = Math.min((window.devicePixelRatio || 1) * quality, 2400 / b.width);
    canvas.width = Math.round(b.width * scale); canvas.height = Math.round(b.height * scale);
    if (gl) gl.viewport(0, 0, canvas.width, canvas.height);
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    var ms = now - last; last = now;
    var dt = Math.min(ms, 50) / 1000;
    clock += dt;
    // struggling machine: draw fewer pixels
    slow = ms > 34 && ms < 400 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 40 && quality > .5) { quality *= .7; slow = 0; measure(); }

    // the grass springs back after the cursor has passed
    wind.vx += (-wind.x * 60 + mouse.vx * 520) * dt; wind.vy += (-wind.y * 60 + mouse.vy * 260) * dt;
    var damp = Math.exp(-3.4 * dt);
    wind.vx *= damp; wind.vy *= damp;
    wind.x = Math.max(-26, Math.min(26, wind.x + wind.vx * dt));
    wind.y = Math.max(-12, Math.min(12, wind.y + wind.vy * dt));
    mouse.vx *= Math.exp(-9 * dt); mouse.vy *= Math.exp(-9 * dt);
    if (mouse.seen) {
      var ease = Math.min(1, dt * 9);
      wind.u += ((mouse.x - box.x) / box.w - wind.u) * ease;
      wind.v += ((mouse.y - box.y) / box.h - wind.v) * ease;
      par.x += ((mouse.x / window.innerWidth - .5) * 2 - par.x) * Math.min(1, dt * 2.5);
      par.y += ((mouse.y / window.innerHeight - .5) * 2 - par.y) * Math.min(1, dt * 2.5);
    }
    gl.uniform1f(loc.t, clock);
    gl.uniform2f(loc.par, -par.x, -par.y * .5);
    gl.uniform2f(loc.mouse, wind.u, wind.v);
    gl.uniform2f(loc.wind, wind.x, wind.y);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    flock.forEach(function (b) { fly(b, dt); });
  }

  function start() {
    if (running || !ready || reduce.matches) return;
    running = true;
    measure();
    last = performance.now();
    raf = requestAnimationFrame(frame);
    document.body.classList.add('meadow-live');
  }
  function stop() {
    running = false;
    cancelAnimationFrame(raf);
    document.body.classList.remove('meadow-live');
  }

  window.addEventListener('pointermove', function (e) {
    if (mouse.seen) {
      mouse.vx = Math.max(-40, Math.min(40, mouse.vx + (e.clientX - mouse.x) * .25));
      mouse.vy = Math.max(-40, Math.min(40, mouse.vy + (e.clientY - mouse.y) * .25));
    }
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.seen = true;
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', function () { mouse.seen = false; });
  window.addEventListener('pointerup', function (e) { if (e.pointerType !== 'mouse') mouse.seen = false; });
  window.addEventListener('pointerdown', function (e) {
    if (!running || e.button || e.target.closest('.notebook, a, button')) return;
    burst(e.clientX - box.x, e.clientY - box.y);
    var p = toDesign(e.clientX, e.clientY);
    gather = { x: p.x, y: p.y, until: clock + 4 };
  });
  window.addEventListener('resize', function () { if (running) { measure(); flock.forEach(retarget); } });

  function load() {
    if (ready || canvas || reduce.matches) return;
    canvas = document.createElement('canvas');
    canvas.className = 'bg__canvas';
    bg.appendChild(canvas);
    front = document.createElement('div');
    front.className = 'bg-front';
    front.setAttribute('aria-hidden', 'true');
    document.body.appendChild(front);
    canvas.addEventListener('webglcontextlost', stop);
    Promise.all(['ground', 'clouds', 'masks'].map(function (n) {
      return fetch(DIR + n + '.webp').then(function (r) {
        if (!r.ok) throw new Error(n);
        return r.blob();
      }).then(function (b) { return createImageBitmap(b); });
    })).then(function (images) {
      if (!initGL(images)) throw new Error('webgl');
      flock = FLOCK.map(build);
      flock.forEach(function (b) { 
        if (b.s.perch) { b.x = -60; b.y = 300; }     // its place in the picture is under the notebook
        b.tx = b.x; b.ty = b.y; b.next = rand(.8, 2.5);
      });
      return Promise.all(flock.map(function (b) { return b.wings[0].decode(); }));
    }).then(function () { ready = true; start(); })
      .catch(function () { canvas.remove(); front.remove(); });   // keep the still picture
  }

  if (document.readyState === 'complete') load(); else window.addEventListener('load', load);
  reduce.addEventListener('change', function () { if (reduce.matches) stop(); else { load(); start(); } });
})();
