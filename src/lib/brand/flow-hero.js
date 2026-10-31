/* Copia del Oryon Design Kit 1.3 (assets/art/flow-hero.js) para la portada de Oryon Learn.
 * Cambios: el tema «system» de esta web sigue a prefers-color-scheme (theme() y su escucha).
 *
 * Oryon Flow · original WaveField hero, reusable local adapter.
 * SOURCE: oryon-flow/frontend_oryonflow/oryonflow-web/assets/js/flow-fields.js
 * Poisson, simplex shaders, palettes, projection and draw formulas preserved.
 * Adaptation: lifecycle, deterministic optional seed, public mount/pause/renderAt.
 * No eval, imports, fetch, worker, network or external dependency. CSP script-src self.
 * Host CSS: position:relative; canvas width/height:100%; canvas display:block.
 * API: const hero=OryonFlowHero.mount('#host'); hero.pause(true); hero.renderAt(6.4).
 * Fallback: keep a static image when mount returns null; class is-flow-hero-ready signals success.
 */
(function () {
  'use strict';
  var motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  var instances = new WeakMap(), live = new Set();
  var pointer = { x: -1e5, y: -1e5 };
  window.addEventListener('pointermove', function (event) {
    if (event.pointerType === 'touch') return;
    pointer.x = event.clientX; pointer.y = event.clientY;
  }, { passive: true });
  window.addEventListener('blur', function () { pointer.x = pointer.y = -1e5; });

  var schemeQuery = window.matchMedia('(prefers-color-scheme: dark)');
  function theme() {
    var t = document.documentElement.getAttribute('data-theme');
    if (t === 'dark' || t === 'light') return t;
    return schemeQuery.matches ? 'dark' : 'light';
  }
  function hex(h) { h = h.replace('#', ''); return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255]; }
  function map(v, a, b, c, d) { return (v - a) * (d - c) / (b - a) + c; }


  /* Bridson Poisson-disc sampling in a w x h box */
  function poisson(w, h, r, tries, random) {
    random = random || Math.random;
    var cell = r / Math.SQRT2, gw = Math.ceil(w / cell), gh = Math.ceil(h / cell), grid = new Int32Array(gw * gh).fill(-1);
    var pts = [], active = [];
    function add(x, y) { var i = pts.length / 2; pts.push(x, y); active.push(i); grid[Math.floor(y / cell) * gw + Math.floor(x / cell)] = i; }
    add(random() * w, random() * h);
    while (active.length) {
      var ai = Math.floor(random() * active.length), idx = active[ai], px = pts[idx * 2], py = pts[idx * 2 + 1], found = false;
      for (var t = 0; t < tries; t++) {
        var ang = random() * Math.PI * 2, rad = r * (1 + random()), x = px + Math.cos(ang) * rad, y = py + Math.sin(ang) * rad;
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        var gx = Math.floor(x / cell), gy = Math.floor(y / cell), ok = true;
        for (var yy = Math.max(0, gy - 2); yy <= Math.min(gh - 1, gy + 2) && ok; yy++) {
          for (var xx = Math.max(0, gx - 2); xx <= Math.min(gw - 1, gx + 2); xx++) {
            var j = grid[yy * gw + xx];
            if (j >= 0) { var dx = pts[j * 2] - x, dy = pts[j * 2 + 1] - y; if (dx * dx + dy * dy < r * r) { ok = false; break; } }
          }
        }
        if (ok) { add(x, y); found = true; break; }
      }
      if (!found) active.splice(ai, 1);
    }
    return pts;
  }

  var NOISE = [
    'vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}',
    'vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}',
    'vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}',
    'vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}',
    'float snoise(vec3 v){',
    ' const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);',
    ' vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);',
    ' vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);',
    ' vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;',
    ' i=mod289(i);',
    ' vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));',
    ' float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx;',
    ' vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);',
    ' vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);',
    ' vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);',
    ' vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));',
    ' vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;',
    ' vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);',
    ' vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));',
    ' p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;',
    ' vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;',
    ' return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));',
    '}'
  ].join('\n');

  /*
   * Wave field. The particle engine of the antigravity.google hero (Poisson
   * dust that never travels; a form passes through it and the particles grow,
   * turn and take colour; the form breathes; layered noise; colour spread by
   * slow noise; still particles go dark in light mode), with our own form: a
   * wave crossing the screen like the surface of a stream. Sharp edge on top,
   * halo underneath. It rests just below the centre, follows the cursor
   * vertically and rises where the cursor is.
   * Closed form of their feedback sim: F = 1.25 (c + d) + 0.3125 k D (c + d - R).
   */
  var WAVE_VS = [
    'precision highp float;',
    'attribute vec2 aRef;',
    'uniform float uTime; uniform vec2 uView; uniform vec2 uC; uniform float uPR; uniform float uPS;',
    'varying float vScale; varying vec2 vLocal; varying float vAng;',
    NOISE,
    'void main(){',
    ' float time=uTime*0.5; vec2 cur=aRef;',
    ' float dist=distance(cur,uC);',
    ' float n0=snoise(vec3(cur*0.2+vec2(18.4924,72.9744),time*0.5));',
    ' float noise1=snoise(vec3(cur*4.0+vec2(88.494,32.4397),time*0.35));',
    ' float noise2=snoise(vec3(cur*4.0+vec2(50.904,120.947),time*0.35));',
    ' float noise3=snoise(vec3(cur*20.0+vec2(18.4924,72.9744),time*0.5));',
    ' float noise4=snoise(vec3(cur*20.0+vec2(50.904,120.947),time*0.5));',
    ' vec2 disp=vec2(noise1,noise2)*0.03+vec2(noise3,noise4)*0.005;',
    ' disp.x+=sin((cur.x*20.0)+(time*4.0))*0.02*clamp(dist,0.0,1.0);',
    ' disp.y+=cos((cur.y*20.0)+(time*3.0))*0.02*clamp(dist,0.0,1.0);',
    ' vec2 base=cur+disp;',
    // The wave: breathes like their ring (0.175 + sin(t)*0.03 + cos(3t)*0.02).
    ' float beat=1.0+(sin(uTime)*0.03+cos(uTime*3.0)*0.02)/0.175;',
    ' float x=cur.x, A=0.075*beat;',
    ' float ph1=x*9.0-uTime*0.8, ph2=x*21.0+uTime*0.5;',
    ' float bump=exp(-(x-uC.x)*(x-uC.x)/0.012)*0.03;',
    ' float yw=uC.y+A*(sin(ph1)*0.75+sin(ph2)*0.25)+bump;',
    ' float dy=A*(cos(ph1)*9.0*0.75+cos(ph2)*21.0*0.25)-bump*2.0*(x-uC.x)/0.012;',
    ' float nl=sqrt(1.0+dy*dy); float sd=(cur.y-yw)/nl; float sd1=sd+n0*0.005;',
    ' vec2 nrm=vec2(-dy,1.0)/nl;',
    ' float W1=0.006, W2=0.107;',
    ' float a1=smoothstep(-W1*2.0,0.0,sd)-smoothstep(0.0,W1,sd1);',
    ' float a2=smoothstep(-W2*2.0,0.0,sd)-smoothstep(0.0,W2,sd1);',
    ' float t3=smoothstep(W2,0.0,sd)*exp(-max(-sd,0.0)/0.22);',
    ' float t=pow(max(a1,0.0),2.0); float t2=pow(max(a2,0.0),3.0);',
    ' t+=t2*3.0; t+=t3*0.4;',
    ' t+=snoise(vec3(cur*30.0+vec2(11.4924,12.9744),time*0.5))*t3*0.5;',
    ' float nS=snoise(vec3(cur*2.0+vec2(18.4924,72.9744),time*0.5));',
    ' t+=pow((nS+1.5)*0.5,2.0)*0.6;',
    ' vec2 P=base*1.25+nrm*0.175*pow(max(t2,0.0),0.75)*0.62*0.3125;',
    ' vScale=t; vLocal=P; vAng=atan(nrm.y,nrm.x);',
    ' gl_Position=vec4(P.x/uView.x,P.y/uView.y,0.0,1.0);',
    ' gl_PointSize=t*7.0*(uPR*0.5)*uPS;',
    '}'
  ].join('\n');

  var WAVE_FS = [
    'precision highp float;',
    'varying float vScale; varying vec2 vLocal; varying float vAng;',
    'uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uC3; uniform float uTime; uniform float uLight;',
    NOISE,
    'float sdRoundBox(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return min(max(q.x,q.y),0.0)+length(max(q,0.0))-r;}',
    'vec2 rotate(vec2 v,float a){float s=sin(a),c=cos(a);return mat2(c,s,-s,c)*v;}',
    'void main(){',
    ' float noiseAngle=snoise(vec3(vLocal*10.0+vec2(18.4924,72.9744),uTime*0.85));',
    ' float noiseColor=(snoise(vec3(vLocal*2.0+vec2(74.664,91.556),uTime*0.5))+1.0)*0.5;',
    ' vec2 uv=gl_PointCoord.xy-vec2(0.5); uv.y*=-1.0; uv=rotate(uv,-vAng+(noiseAngle*0.5));',
    ' float h=0.8; float progress=smoothstep(0.0,0.75,pow(noiseColor,2.0));',
    ' vec3 col=mix(mix(uC1,uC2,progress/h),mix(uC2,uC3,(progress-h)/(1.0-h)),step(h,progress));',
    ' float rounded=smoothstep(0.1,0.0,sdRoundBox(uv,vec2(0.5,0.2),0.25));',
    ' float a=rounded*smoothstep(0.1,0.2,vScale);',
    ' if(a<0.01) discard;',
    ' col=clamp(col,0.0,1.0);',
    ' col=mix(col,col*clamp(vScale*0.5,0.0,1.0),uLight);',
    ' gl_FragColor=vec4(col,clamp(a,0.0,1.0));',
    '}'
  ].join('\n');

  // Brand only (Oryon Flow brand kit): blue #1478D5, a lighter tint of it and offblack #141314.
  // On dark the third stop is the page colour, so those particles fade out, as in the original.
  var WAVE_PAL = { light: ['#1478d5', '#5aa9ef', '#141314'], dark: ['#1478d5', '#6db3f2', '#141314'] };

  function Noise1D(random) { random = random || Math.random; var p = []; for (var i = 0; i < 256; i++) p[i] = random(); this.v = function (x) { var i = Math.floor(x), f = x - i, a = p[i & 255], b = p[(i + 1) & 255]; f = f * f * (3 - 2 * f); return a + (b - a) * f; }; }


  function seededRandom(seed) {
    var n = (Number(seed) || 1729) >>> 0;
    return function () { n = (1664525 * n + 1013904223) >>> 0; return n / 4294967296; };
  }
  function WaveField(el, options) {
    options = options || {};
    this.el = el;
    this.mode = options.theme || el.getAttribute('data-field-theme') || 'auto';
    this.density = Number(options.density || el.getAttribute('data-density') || 230);
    this.pscale = Number(options.particleScale || el.getAttribute('data-particles-scale') || 0.59);
    this.restY = Number(options.waveY == null ? el.getAttribute('data-wave-y') || -0.03 : options.waveY);
    this.random = options.seed == null ? Math.random : seededRandom(options.seed);
    this.paused = options.paused == null ? document.documentElement.dataset.motion === 'paused' : !!options.paused;
    this.canvas = document.createElement('canvas'); this.canvas.setAttribute('aria-hidden', 'true'); el.appendChild(this.canvas);
    var gl = this.canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false });
    if (!gl) { this.canvas.remove(); throw new Error('WebGL is unavailable; retain the static Flow hero fallback.'); }
    this.gl = gl;
    try { this.prog = this.link(WAVE_VS, WAVE_FS); this.buf = gl.createBuffer(); }
    catch (error) { this.canvas.remove(); throw error; }
    this.noise = new Noise1D(this.random); this.c = [0, this.restY];
    var self = this; this.loc = { aRef: gl.getAttribLocation(this.prog, 'aRef') };
    ['uTime', 'uView', 'uC', 'uPR', 'uPS', 'uC1', 'uC2', 'uC3', 'uLight'].forEach(function (n) { self.loc[n] = gl.getUniformLocation(self.prog, n); });
    this.t0 = 0; this.time = 0; this.last = null; this.raf = null; this.destroyed = false; this.contextLost = false;
    var rect = el.getBoundingClientRect(); this.visible = rect.bottom > 0 && rect.top < innerHeight && rect.right > 0 && rect.left < innerWidth;
    this.resize(); this.applyTheme(); this.draw(0, false);
    this.onVisibility = function () { self.sync(); };
    this.onMotion = function (event) { if (event.detail && typeof event.detail.paused === 'boolean') self.pause(event.detail.paused); };
    this.onTheme = function () { self.applyTheme(); self.draw(self.time * 1000, false); };
    this.onReduced = function () { self.sync(); };
    this.onContextLost = function (event) { event.preventDefault(); self.contextLost = true; self.ready = false; self.stop(); el.classList.remove('is-flow-hero-ready'); };
    this.onContextRestored = function () {
      if (self.destroyed) return;
      try {
        self.prog = self.link(WAVE_VS, WAVE_FS); self.buf = gl.createBuffer();
        self.loc.aRef = gl.getAttribLocation(self.prog, 'aRef');
        ['uTime', 'uView', 'uC', 'uPR', 'uPS', 'uC1', 'uC2', 'uC3', 'uLight'].forEach(function (n) { self.loc[n] = gl.getUniformLocation(self.prog, n); });
        self.contextLost = false; self.resize(); self.applyTheme(); self.draw(self.time * 1000, false);
        self.ready = true; el.classList.add('is-flow-hero-ready'); self.sync();
      } catch (error) { self.contextLost = true; self.ready = false; el.classList.remove('is-flow-hero-ready'); }
    };
    this.canvas.addEventListener('webglcontextlost', this.onContextLost);
    this.canvas.addEventListener('webglcontextrestored', this.onContextRestored);
    document.addEventListener('visibilitychange', this.onVisibility);
    document.addEventListener('ttc:motion', this.onMotion);
    document.addEventListener('oryon:motion', this.onMotion);
    document.addEventListener('of:theme', this.onTheme);
    if (motionQuery.addEventListener) motionQuery.addEventListener('change', this.onReduced); else motionQuery.addListener(this.onReduced);
    if (schemeQuery.addEventListener) schemeQuery.addEventListener('change', this.onTheme);
    this.themeObserver = new MutationObserver(this.onTheme);
    this.themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    this.io = new IntersectionObserver(function (entries) { self.visible = entries[0].isIntersecting; self.sync(); }, { threshold: 0 });
    this.io.observe(el);
    this.onResize = function () {
      clearTimeout(self.resizeTimer);
      self.resizeTimer = setTimeout(function () {
        if (self.destroyed || self.contextLost) return;
        var r = el.getBoundingClientRect(), pr = Math.min(devicePixelRatio || 1, 2);
        if (r.width !== self.w || r.height !== self.h || pr !== self.pr) { self.resize(); self.draw(self.time * 1000, false); }
        self.sync();
      }, 150);
    };
    this.ro = new ResizeObserver(this.onResize); this.ro.observe(el);
    window.addEventListener('resize', this.onResize, { passive: true });
    el.classList.add('is-flow-hero-ready'); this.ready = true; this.sync();
  }

  WaveField.prototype.link = function (vs, fs) {
    var gl = this.gl;
    function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
    var p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  };
  WaveField.prototype.applyTheme = function () {
    var dark = this.mode === 'dark' || (this.mode === 'auto' && theme() === 'dark');
    this.cols = WAVE_PAL[dark ? 'dark' : 'light'].map(hex); this.light = dark ? 0 : 1;
  };
  WaveField.prototype.resize = function () {
    var gl = this.gl, r = this.el.getBoundingClientRect(), pr = Math.min(window.devicePixelRatio || 1, 2);
    this.pr = pr; this.w = Math.max(1, r.width); this.h = Math.max(1, r.height);
    this.canvas.width = Math.round(this.w * pr); this.canvas.height = Math.round(this.h * pr);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    // Their camera (fov 40 at z 3.1, mesh x5): visible half height 0.2257 in displayed units.
    var hy = 0.2257, hx = hy * (this.w / this.h); this.view = [hx, hy];
    var mx = hx / 1.25 + 0.05, my = hy / 1.25 + 0.05;
    var raw = poisson(mx * 2, my * 2, map(this.density, 0, 300, 10, 2) / 250, 20, this.random), pts = new Float32Array(raw.length);
    for (var i = 0; i < raw.length; i += 2) { pts[i] = raw[i] - mx; pts[i + 1] = raw[i + 1] - my; }
    this.count = pts.length / 2;
    this.points = pts;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferData(gl.ARRAY_BUFFER, pts, gl.STATIC_DRAW);
    this.ps = (Math.max(this.w, 1100) / 2000) * this.pscale;
  };
  WaveField.prototype.draw = function (now, advance) {
    var gl = this.gl; if (!gl) return;
    var time = (now - this.t0) / 1000, r = this.el.getBoundingClientRect();
    var inside = !motionQuery.matches && !this.paused && pointer.x >= r.left && pointer.x <= r.right && pointer.y >= r.top && pointer.y <= r.bottom;
    var nx = (this.noise.v(time * 0.66 + 94.234) - 0.5) * 2, ny = (this.noise.v(time * 0.75 + 21.028) - 0.5) * 2, target, k;
    if (inside) {
      var mx = (((pointer.x - r.left) / r.width) * 2 - 1) * this.view[0] / 1.25, my = -(((pointer.y - r.top) / r.height) * 2 - 1) * this.view[1] / 1.25;
      target = [mx * 0.9 + nx * 0.02, my * 0.9 + ny * 0.02]; k = 0.02;
    } else { target = [nx * 0.08, this.restY + ny * 0.03]; k = 0.01; }
    if (advance !== false) { this.c[0] += (target[0] - this.c[0]) * k; this.c[1] += (target[1] - this.c[1]) * k; }
    var L = this.loc, c = this.cols;
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.prog); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.enableVertexAttribArray(L.aRef); gl.vertexAttribPointer(L.aRef, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1f(L.uTime, time); gl.uniform2f(L.uView, this.view[0], this.view[1]); gl.uniform2f(L.uC, this.c[0], this.c[1]);
    gl.uniform1f(L.uPR, this.pr); gl.uniform1f(L.uPS, this.ps);
    gl.uniform3fv(L.uC1, c[0]); gl.uniform3fv(L.uC2, c[1]); gl.uniform3fv(L.uC3, c[2]); gl.uniform1f(L.uLight, this.light);
    gl.drawArrays(gl.POINTS, 0, this.count);
  };

  WaveField.prototype.stop = function () { if (this.raf !== null) cancelAnimationFrame(this.raf); this.raf = null; this.last = null; };
  WaveField.prototype.mayAnimate = function () { return !this.destroyed && !this.contextLost && !this.paused && !motionQuery.matches && this.visible && !document.hidden; };
  WaveField.prototype.sync = function () {
    if (!this.mayAnimate()) { this.stop(); return; }
    if (this.raf !== null) return;
    var self = this;
    function frame(now) {
      self.raf = null;
      if (!self.mayAnimate()) { self.stop(); return; }
      var dt = self.last == null ? 1 / 60 : Math.max(0, Math.min(0.05, (now - self.last) / 1000));
      self.last = now; self.time += dt; self.draw(self.time * 1000, true);
      self.raf = requestAnimationFrame(frame);
    }
    this.raf = requestAnimationFrame(frame);
  };
  WaveField.prototype.pause = function (paused) { this.paused = !!paused; this.sync(); return this; };
  // Render an exact shader phase without advancing pointer smoothing. Pauses the
  // instance; call pause(false) to continue from this logical time, without a jump.
  WaveField.prototype.renderAt = function (seconds) {
    this.pause(true); this.time = Math.max(0, Number(seconds) || 0); this.draw(this.time * 1000, false); return this;
  };
  WaveField.prototype.destroy = function () {
    if (this.destroyed) return;
    this.destroyed = true; this.stop(); clearTimeout(this.resizeTimer);
    this.io.disconnect(); this.ro.disconnect(); this.themeObserver.disconnect();
    document.removeEventListener('visibilitychange', this.onVisibility);
    document.removeEventListener('ttc:motion', this.onMotion); document.removeEventListener('oryon:motion', this.onMotion);
    document.removeEventListener('of:theme', this.onTheme);
    window.removeEventListener('resize', this.onResize);
    if (motionQuery.removeEventListener) motionQuery.removeEventListener('change', this.onReduced); else motionQuery.removeListener(this.onReduced);
    if (schemeQuery.removeEventListener) schemeQuery.removeEventListener('change', this.onTheme);
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
    if (!this.contextLost) { this.gl.deleteBuffer(this.buf); this.gl.deleteProgram(this.prog); }
    this.canvas.remove(); this.el.classList.remove('is-flow-hero-ready'); instances.delete(this.el); live.delete(this);
  };
  function mount(target, options) {
    var el = typeof target === 'string' ? document.querySelector(target) : target;
    if (!el) return null;
    if (instances.has(el)) return instances.get(el);
    try { var field = new WaveField(el, options); instances.set(el, field); live.add(field); return field; }
    catch (error) { el.classList.add('is-flow-hero-unsupported'); if (window.console) console.warn('Oryon Flow hero:', error.message); return null; }
  }
  window.OryonFlowHero = {
    mount: mount,
    pause: function (paused) { live.forEach(function (field) { field.pause(paused); }); },
    config: Object.freeze({ density: 230, particleScale: 0.59, waveY: -0.03, maxDPR: 2 }),
    source: 'oryon-flow/frontend_oryonflow/oryonflow-web/assets/js/flow-fields.js'
  };
  function boot() { document.querySelectorAll('[data-flow-hero]').forEach(function (el) { mount(el); }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true }); else boot();
})();
