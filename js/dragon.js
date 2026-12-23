// The dragon reads its newspaper: breathes, blinks, sways its tail, glances at the cursor
// and huffs when poked. One texture (tools/dragon/split.py) is bent by a small shader; the
// original picture stays in place without WebGL and under reduced motion.
//
// All coordinates are pixels of the 1024×1024 drawing.
(function () {
  var img = document.querySelector('.dragon');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!img || !window.fetch || !window.createImageBitmap) return;

  var VERT = 'attribute vec2 a; varying vec2 p; void main(){ p = vec2(a.x+1., 1.-a.y)*512.; gl_Position = vec4(a,0.,1.); }';
  var FRAG = [
    'precision highp float;',
    'varying vec2 p;',
    'uniform sampler2D tex;',
    'uniform float t, nod, neck, whisk, ear, tail, curl, foot1, foot2, breath, paper, leaf, lid;',
    'uniform vec2 look;',
    'float S(float a, float b, float x){ return smoothstep(a, b, x); }',
    'vec2 turn(vec2 q, vec2 c, float a){ q -= c; float s = sin(a), k = cos(a); return vec2(k*q.x - s*q.y, s*q.x + k*q.y) - q; }',
    'vec4 tap(vec2 q, float row){ if (q.x < 1. || q.y < 1. || q.x > 1023. || q.y > 1023.) return vec4(0.);',
    '  return texture2D(tex, vec2(q.x, q.y + row*1024.)/vec2(1024., 2048.), -.5); }',

    'vec2 bodyShift(vec2 p){',
    '  vec2 d = vec2(0., breath*(1. - S(560., 680., p.y)));',
    // head and neck
    '  float face = 1. - S(400., 470., p.y);',
    '  float w = mix(face, 1. - S(190., 350., p.y), S(585., 660., p.x));',
    '  d += turn(p, vec2(690., 360.), neck)*w;',
    '  float lo = mix(690., 600., S(150., 200., p.y));',
    '  d += turn(p, vec2(628., 200.), nod)*face*(1. - S(lo, lo + 50., p.x));',
    '  d.x += whisk*S(303., 400., p.y)*face*(1. - S(560., 600., p.x));',
    '  d += turn(p, vec2(622., 172.), ear)*S(629., 695., p.x)*(1. - S(192., 208., p.y));',
    // tail
    '  float back = S(607., 643., p.x)*S(650., 700., p.y);',
    '  d += turn(p, vec2(600., 870.), tail)*back*mix(.5*S(570., 834., p.x), 1., 1. - S(782., 870., p.y));',
    '  d += turn(p, vec2(825., 790.), curl)*back*(1. - S(755., 820., p.y));',
    // dangling feet
    '  d += turn(p, vec2(407., 803.), foot1)*(1. - S(366., 406., p.x))*S(740., 752., p.y)*(1. - S(808., 826., p.y));',
    '  d += turn(p, vec2(448., 801.), foot2)*(1. - S(438., 457., p.x))*S(800., 826., p.y);',
    '  return d; }',

    'vec2 paperShift(vec2 p){',
    '  vec2 d = vec2(0., breath*(1. - S(560., 680., p.y)));',
    '  d += turn(p, vec2(672., 500.), paper)*(1. - S(600., 680., p.y));',
    '  float w = pow(clamp((415. - p.x)/220., 0., 1.), 1.5)*(1. - S(505., 580., p.y));',
    '  d.y += w*leaf*(sin(t*2.1 + p.x*.021 + p.y*.03) + .5*sin(t*3.7 + p.x*.034));',
    '  d.x += (1. - S(303., 410., p.y))*S(540., 680., p.x)*leaf*.25*sin(t*1.7);',
    '  return d; }',

    'float disc(vec2 q, vec2 c, vec2 r){ return 1. - S(.88, 1.08, length((q - c)/r)); }',
    'void main(){',
    '  vec2 q = p - bodyShift(p);',
    '  float eye = tap(q, 1.).a*(1. - step(290., q.y));',
    // eyelids: the skin above the lid line is pulled down over the eye
    '  float v = q.y - (194. + (q.x - 517.)*.235), H = mix(9., 17., S(538., 552., q.x))*lid;',
    '  float side = S(504., 508., q.x)*(1. - S(584., 594., q.x));',
    '  float lash = max(1. - S(2., 5., v), 1. - S(515., 518., q.x))*side;',     // the lid line itself moves too
    '  float cover = max(eye, lash);',
    '  bool shut = cover > .02 && v >= 0. && v < H;',
    '  vec2 e = q;',
    '  if (v < H && v > -20. && (v < 0. || shut)) {',
    '    e.y += (-20. + (v + 20.)*20./(20. + H) - v)*side;',
    '  }',
    '  vec4 c = tap(e, 0.);',
    '  if (shut) c = mix(tap(q, 0.), c, cover);',
    '  else {',
    '    vec2 a = vec2(521.3, 199.3) + look*vec2(.72, 1.), b = vec2(550., 205.) + look;',
    '    float pupil = max(disc(q, a, vec2(9.2, 8.2)), disc(q, b, vec2(9.6, 10.6)));',
    '    vec3 ink = mix(vec3(.17,.12,.09), vec3(.95), max(disc(q, a + vec2(5.2,-.6), vec2(1.3)), disc(q, b + vec2(6.,2.6), vec2(1.6))));',
    '    c.rgb = mix(c.rgb, ink, pupil*eye*c.a);',
    '  }',
    '  vec2 n = p - paperShift(p);',
    '  vec4 s = tap(n, 1.)*step(290., n.y);',
    '  gl_FragColor = s + c*(1. - s.a);',
    '}'
  ].join('\n');

  var NAMES = ['t', 'nod', 'neck', 'whisk', 'ear', 'tail', 'curl', 'foot1', 'foot2', 'breath', 'paper', 'leaf', 'lid', 'look'];
  var RAD = Math.PI / 180;
  var canvas, gl, loc = {}, box = img.parentNode, raf = 0, last = 0, t = 0, ready = false;
  var mouse = { x: 0, y: 0, at: -99 }, hover = false;
  var blink = { at: 2.5, from: -9 }, rustle = 6, flick = 4, huff = -9;

  // damped springs: value, velocity, stiffness, damping
  function spring(k, c) { return { x: 0, v: 0, k: k, c: c }; }
  function pull(s, to, dt) { s.v += (to - s.x) * s.k * dt; s.v *= Math.exp(-s.c * dt); s.x += s.v * dt; return s.x; }
  var nod = spring(60, 9), neck = spring(34, 7), whisk = spring(70, 3.2), ear = spring(160, 7), paper = spring(90, 5);
  var lookX = spring(260, 26), lookY = spring(260, 26), squint = spring(120, 18), gust = spring(6, 4);

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function rand(a, b) { return a + Math.random() * (b - a); }

  function initGL(bitmap) {
    gl = canvas.getContext('webgl', { alpha: true, antialias: false });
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
    var a = gl.getAttribLocation(prog, 'a');
    gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    NAMES.forEach(function (n) { loc[n] = gl.getUniformLocation(prog, n); });
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    bitmap.close();
    return true;
  }

  function size() {
    var s = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--s')) || 1;
    var px = Math.round(clamp(313 * s * (window.devicePixelRatio || 1), 128, 1024));
    if (canvas.width !== px) { canvas.width = canvas.height = px; gl.viewport(0, 0, px, px); }
  }

  function pose(dt) {
    var watching = t - mouse.at < 2.2, lx, ly, chin = 0, lean = 0;
    if (watching) {
      var r = box.getBoundingClientRect(), w = r.width || 1;
      var dx = (mouse.x - r.left) / w - .5, dy = (mouse.y - r.top) / w - .26;    // from the eyes
      dx = Math.tanh(dx * 1.6); dy = Math.tanh(dy * 1.6);
      lx = dx < 0 ? dx * 2 : dx * 17; ly = dy * 3;
      chin = -dy * 6 + Math.max(0, dx) * 2; lean = dx * 2.2;
    } else {                                      // along the line, back, next line
      var line = t / 2.6, along = line % 1;
      lx = along < .82 ? along / .82 * 6 : (1 - along) / .18 * 6;
      ly = 1 + (Math.floor(line) % 4) * .6;
      chin = -1.5 - (Math.floor(line) % 4) * .4 + Math.sin(t * .7) * .6;
      lean = Math.sin(t * .45) * .7;
    }

    // huff: breathe in, snort, settle
    var h = t - huff, inhale = h < .42, snort = h >= .42 && h < .85;
    if (inhale) { chin = 7; lean = 3; } else if (snort) { chin = -7; lean = -3; }

    if (t > blink.at) { blink.from = t; blink.at = t + (Math.random() < .2 ? .32 : rand(2.4, 5.5)); }
    var b = (t - blink.from) / .2, closed = b < 1 ? Math.sin(Math.PI * b) : 0;
    var lids = pull(squint, inhale ? .95 : snort ? .6 : hover ? .34 : 0, dt);

    if (t > rustle) { rustle = t + rand(8, 14); paper.v += rand(.9, 1.4) * 14; gust.x = 1; }
    if (t > flick) { flick = t + rand(4, 9); ear.v -= 150; }

    var n = pull(nod, chin, dt), k = pull(neck, lean, dt);
    pull(whisk, -(nod.v + neck.v) * .22 + Math.sin(t * 1.3) * 2.2, dt);
    var g = Math.max(0, pull(gust, 0, dt));
    var kick = Math.pow(Math.max(0, Math.sin(t * .55)), 6);       // taps a foot now and then

    return {
      t: t, nod: n * RAD, neck: k * RAD, whisk: whisk.x, ear: pull(ear, 0, dt) * RAD,
      tail: (Math.sin(t * .9) * 2.6 + Math.sin(t * .37) * 1.2) * RAD,
      curl: (Math.sin(t * .9 - 1.1) * 4 + (hover ? Math.sin(t * 7) * 1.5 : 0)) * RAD,
      foot1: (Math.sin(t * 1.1) * 2 + kick * Math.sin(t * 9) * 5) * RAD,
      foot2: Math.sin(t * 1.1 + 1.4) * 2.5 * RAD,
      breath: Math.sin(t * 1.5) * 1.8 - (inhale ? 1.5 : 0),
      paper: pull(paper, Math.sin(t * .8) * .25, dt) * RAD, leaf: 2.6 + g * 7,
      lid: clamp(Math.max(closed, lids), 0, 1),
      look: [pull(lookX, lx, dt), pull(lookY, ly, dt)]
    };
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    var dt = Math.min((now - last) / 1000, .032);
    last = now;
    if (!canvas.offsetParent) return;             // another spread is open
    t += dt;
    var u = pose(dt);
    NAMES.forEach(function (n) { if (n === 'look') gl.uniform2f(loc.look, u.look[0], u.look[1]); else gl.uniform1f(loc[n], u[n]); });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // Smoke from the nostril, drawn over the picture.
  function smoke() {
    for (var i = 0; i < 9; i++) {
      var s = document.createElement('i'), d = rand(20, 32);
      s.className = 'smoke';
      s.style.cssText = 'left:46%;top:27%;width:' + d + 'px;height:' + d + 'px';
      box.appendChild(s);
      var x = -rand(22, 74), y = rand(-6, 22);
      s.animate([
        { transform: 'translate(-50%,-50%) scale(.35)', opacity: 0 },
        { opacity: .9, offset: .15 },
        { transform: 'translate(' + x + 'px,' + (y - 34) + 'px) scale(1.7)', opacity: 0 }
      ], { duration: rand(1300, 2000), delay: 420 + i * 45, easing: 'cubic-bezier(0.25, 0.46, 0.45, 0.94)', fill: 'both' }).onfinish = s.remove.bind(s);
    }
  }
  function poke() {
    if (!raf || t - huff < 1.6) return;
    huff = t;
    smoke();
    setTimeout(function () { paper.v -= 34; gust.x = 1.3; ear.v -= 200; }, 430);
  }

  function start() {
    if (raf || !ready || reduce.matches) return;
    size();
    box.classList.add('is-live');
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  function stop() { cancelAnimationFrame(raf); raf = 0; box.classList.remove('is-live'); }

  function load() {
    if (canvas || reduce.matches) return;
    canvas = document.createElement('canvas');
    canvas.className = 'dragon dragon--live';
    canvas.style.transform = img.style.transform;
    canvas.addEventListener('webglcontextlost', function () { ready = false; stop(); });
    fetch('assets/img/dragon-layers.webp').then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return r.blob();
    }).then(function (b) { return createImageBitmap(b, { premultiplyAlpha: 'premultiply' }); }).then(function (bmp) {
      if (!initGL(bmp)) throw new Error('webgl');
      box.appendChild(canvas);
      var hit = document.createElement('span');
      hit.className = 'dragon dragon__hit';
      hit.style.transform = img.style.transform;
      hit.addEventListener('pointerenter', function () { hover = true; });
      hit.addEventListener('pointerleave', function () { hover = false; });
      hit.addEventListener('click', poke);
      box.appendChild(hit);
      ready = true;
      start();
    }).catch(function () { canvas.remove(); });   // keep the still picture
  }

  window.addEventListener('pointermove', function (e) { mouse.x = e.clientX; mouse.y = e.clientY; mouse.at = t; }, { passive: true });
  window.addEventListener('resize', function () { if (raf) size(); });
  if (document.readyState === 'complete') load(); else window.addEventListener('load', load);
  reduce.addEventListener('change', function () { if (reduce.matches) stop(); else { load(); start(); } });
})();
