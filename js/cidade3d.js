/* ==========================================================
   Cidade 3D (WebGL2, sem bibliotecas)
   Foto + mapa de profundidade → a câmera entra na rua de verdade.
   Camadas: plano (foto sem as pessoas/táxis) · título · personagens · chuva.
   Arquivos em assets/cidade/ (troque pelos seus, mesmas dimensões).
   ========================================================== */
(function () {
  "use strict";

  var BASE = "assets/cidade/";
  var IMG_ASPECT = 736 / 1308;          // largura / altura da foto
  var VP = [0.5, 0.5];                  // ponto de fuga na foto (0..1)

  // personagens recortados (posição em 0..1 na foto; fx/fy = pés/base)
  // walk = o quanto "andam" em direção ao ponto de fuga durante o scroll
  var SPRITES = [
    { id: "taxiB",   x: 0.8261, y: 0.5321, w: 0.1603, h: 0.0864, depth: 0.206, fx: 0.906, fy: 0.614, walk: 0.050, kind: "car",    ph: 1.7 },
    { id: "taxiA",   x: 0.6046, y: 0.5329, w: 0.2554, h: 0.1208, depth: 0.217, fx: 0.732, fy: 0.649, walk: 0.075, kind: "car",    ph: 0.4 },
    { id: "pessoaC", x: 0.3736, y: 0.5099, w: 0.2514, h: 0.2171, depth: 0.374, fx: 0.499, fy: 0.722, walk: 0.060, kind: "person", ph: 2.1 },
    { id: "pessoaB", x: 0.2201, y: 0.5344, w: 0.1658, h: 0.2309, depth: 0.471, fx: 0.303, fy: 0.761, walk: 0.048, kind: "person", ph: 0.2 },
    { id: "pessoaA", x: 0.0897, y: 0.5275, w: 0.1535, h: 0.2240, depth: 0.453, fx: 0.166, fy: 0.747, walk: 0.040, kind: "person", ph: 1.2 }
  ];

  var COMMON = [
    "#version 300 es",
    "precision highp float;",
    "uniform vec2 uCC; uniform vec2 uVis; uniform vec2 uVP; uniform vec2 uCam;",
    "uniform float uDolly; uniform float uTime; uniform vec2 uRes;",
    "float S(float d){ return 1.0 + uDolly*(0.15 + 1.55*d); }",
    "float h21(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }",
    "float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);",
    "  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }",
    // luzes de neon / faróis pulsando, cada ponto com a sua fase
    "vec3 lights(vec3 c, vec2 img, float boost){",
    "  float mx=max(c.r,max(c.g,c.b)); float mn=min(c.r,min(c.g,c.b));",
    "  float neon=smoothstep(0.55,0.95,mx)*smoothstep(0.15,0.6,mx-mn);",
    "  vec2 cell=floor(img*vec2(30.0,54.0)); float ph=h21(cell);",
    "  float f=0.5+0.5*sin(uTime*(0.9+ph*2.4)+ph*6.2831+uDolly*14.0);",
    "  return c*(1.0+neon*(0.10+0.42*f)*boost);",
    "}"
  ].join("\n");

  var VS_FULL = [
    "#version 300 es",
    "void main(){ vec2 p=vec2(float(gl_VertexID&1), float(gl_VertexID>>1)); gl_Position=vec4(p*2.0-1.0,0.0,1.0); }"
  ].join("\n");

  var FS_PLATE = COMMON + [
    "",
    "uniform sampler2D uPlate; uniform sampler2D uDepth; uniform sampler2D uTitle;",
    "uniform vec4 uTitleBox; uniform float uTitleA; uniform float uTitleD; uniform float uHaze;",
    "out vec4 o;",
    "void main(){",
    "  vec2 suv=vec2(gl_FragCoord.x/uRes.x, 1.0-gl_FragCoord.y/uRes.y);",
    "  vec2 V=uCC+(suv-0.5)*uVis;",
    // câmera: resolve, por pixel, qual ponto da foto aparece ali (paralaxe por profundidade)
    "  vec2 src=V; float d=0.3;",
    "  for(int i=0;i<5;i++){ d=texture(uDepth,clamp(src,0.0,1.0)).r; src=uVP+(V-uVP-uCam*(d-0.3))/S(d); }",
    // reflexos do asfalto molhado tremendo
    "  float road=smoothstep(0.58,0.72,src.y);",
    "  src.x+=road*(sin(src.y*150.0+uTime*2.4+uDolly*40.0)*0.0016+sin(src.y*64.0-uTime*1.4+src.x*40.0)*0.0013);",
    "  src.y+=road*sin(src.x*90.0+uTime*1.8)*0.0006;",
    "  vec2 sc=clamp(src,0.001,0.999);",
    "  vec3 col=texture(uPlate,sc).rgb;",
    // brilho (bloom barato com mipmaps)
    "  vec3 bl=textureLod(uPlate,sc,3.0).rgb*0.6+textureLod(uPlate,sc,5.0).rgb*0.4;",
    "  col+=max(bl-0.30,0.0)*1.15;",
    "  col=lights(col,sc,1.0);",
    // neblina azulada que anda, mais forte longe
    "  float hz=vnoise(src*vec2(5.0,9.0)+vec2(uTime*0.02,-uTime*0.012))*0.6+vnoise(src*vec2(12.0,20.0)-vec2(uTime*0.03,0.0))*0.4;",
    "  col+=vec3(0.035,0.085,0.15)*hz*(1.0-d)*uHaze;",
    // título entre as camadas: some atrás de quem está mais perto
    "  float dT=uTitleD;",
    "  vec2 T=uVP+(V-uVP-uCam*(dT-0.3))/S(dT);",
    "  vec2 tuv=(T-uTitleBox.xy)/uTitleBox.zw+0.5;",
    "  if(tuv.x>0.0&&tuv.x<1.0&&tuv.y>0.0&&tuv.y<1.0){",
    "    vec4 t=texture(uTitle,tuv); vec4 g=textureLod(uTitle,tuv,4.5);",
    "    float occ=smoothstep(dT,dT+0.035,d);",
    "    float vis=(1.0-occ)*uTitleA;",
    "    col+=vec3(0.10,0.45,0.85)*g.a*0.9*vis;",
    "    col=col*(1.0-t.a*vis)+t.rgb*vis;",
    "  }",
    "  col=mix(col,col*vec3(0.93,1.0,1.08),0.4);",
    "  o=vec4(col,1.0);",
    "}"
  ].join("\n");

  var VS_SPRITE = COMMON + [
    "",
    "uniform vec4 uBox; uniform float uD; uniform vec2 uAnchor; uniform vec2 uMove; uniform float uMS;",
    "out vec2 vTex;",
    "void main(){",
    "  vec2 c=vec2(float(gl_VertexID&1), float(gl_VertexID>>1));",
    "  vec2 P0=uBox.xy+c*uBox.zw; vTex=P0;",
    "  vec2 P=uAnchor+(P0-uAnchor)*uMS+uMove;",
    "  vec2 outp=uVP+(P-uVP)*S(uD)+uCam*(uD-0.3);",
    "  vec2 suv=(outp-uCC)/uVis+0.5;",
    "  gl_Position=vec4(suv.x*2.0-1.0, 1.0-suv.y*2.0, 0.0, 1.0);",
    "}"
  ].join("\n");

  var FS_SPRITE = COMMON + [
    "",
    "uniform sampler2D uSprites; uniform float uBoost;",
    "in vec2 vTex; out vec4 o;",
    "void main(){",
    "  vec4 s=texture(uSprites,vTex);",
    "  vec3 c=s.a>0.001? s.rgb/s.a : vec3(0.0);",
    "  vec3 bl=textureLod(uSprites,vTex,3.0).rgb;",
    "  c+=max(bl-0.25,0.0)*0.6;",
    "  c=lights(c,vTex,uBoost);",
    "  c=mix(c,c*vec3(0.93,1.0,1.08),0.4);",
    "  o=vec4(c*s.a,s.a);",
    "}"
  ].join("\n");

  var FS_RAIN = COMMON + [
    "",
    "uniform float uRain; uniform float uRainOff; uniform vec2 uVPs; uniform float uAspect;",
    "out vec4 o;",
    "float layer(vec2 uv,float cols,float speed,float len,float width,float seed){",
    "  uv.x+=uv.y*0.10;",
    "  vec2 g=vec2(uv.x*cols, uv.y*cols*0.28);",
    "  float cid=floor(g.x); float rs=h21(vec2(cid,seed));",
    "  float yy=g.y-uTime*speed*(0.75+rs*0.5)-uRainOff*speed+rs*40.0;",
    "  float cell=floor(yy); float f=fract(yy);",
    "  float r3=h21(vec2(cid,cell+seed*13.0));",
    "  float x=fract(g.x)-(0.15+0.7*r3);",
    "  float on=step(0.60,h21(vec2(cid+3.0,cell+seed)));",
    "  float a=smoothstep(width,0.0,abs(x))*on*step(f,len)*pow(clamp(f/len,0.0,1.0),2.0);",
    "  return a;",
    "}",
    "void main(){",
    "  vec2 suv=vec2(gl_FragCoord.x/uRes.x, 1.0-gl_FragCoord.y/uRes.y);",
    "  float a=0.0;",
    "  float k[3]=float[3](0.25,0.9,2.2);",
    "  for(int i=0;i<3;i++){",
    "    vec2 uv=uVPs+(suv-uVPs)/(1.0+uDolly*k[i]);",
    "    uv.x*=max(uAspect,1.0);",
    "    if(i==0) a+=layer(uv,70.0,5.0,0.55,0.07,3.0)*0.16;",
    "    if(i==1) a+=layer(uv,42.0,8.5,0.65,0.09,7.0)*0.22;",
    "    if(i==2) a+=layer(uv,20.0,14.0,0.75,0.12,11.0)*0.30;",
    "  }",
    "  a*=uRain;",
    "  o=vec4(vec3(0.70,0.86,1.0)*a,a*0.4);",
    "}"
  ].join("\n");

  function compile(gl, type, src, label) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.warn("[cidade3d] shader " + label + ":", gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  }
  function program(gl, vs, fs, label) {
    var a = compile(gl, gl.VERTEX_SHADER, vs, label + ".vs"), b = compile(gl, gl.FRAGMENT_SHADER, fs, label + ".fs");
    if (!a || !b) return null;
    var p = gl.createProgram();
    gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn("[cidade3d] link " + label, gl.getProgramInfoLog(p)); return null; }
    var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < n; i++) { var info = gl.getActiveUniform(p, i); var nm = info.name.replace(/\[0\]$/, ""); u[nm] = gl.getUniformLocation(p, info.name); }
    return { p: p, u: u };
  }
  function loadImg(src) {
    return new Promise(function (res, rej) {
      var im = new Image(); im.decoding = "async";
      im.onload = function () { res(im); }; im.onerror = function () { rej(new Error("imagem " + src)); };
      im.src = src;
    });
  }
  function tex(gl, img, opts) {
    var t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!opts.premult);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (opts.mip) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
    else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return t;
  }

  function makeTitle(text) {
    var cv = document.createElement("canvas"), w = 2048, h = 420;
    cv.width = w; cv.height = h;
    var c = cv.getContext("2d");
    var size = 340;
    c.font = "800 " + size + "px Poppins, system-ui, sans-serif";
    if ("letterSpacing" in c) c.letterSpacing = "-10px";
    var m = c.measureText(text).width;
    size = Math.floor(size * Math.min(1, (w - 120) / m));
    c.font = "800 " + size + "px Poppins, system-ui, sans-serif";
    if ("letterSpacing" in c) c.letterSpacing = Math.round(-size * 0.03) + "px";
    c.textAlign = "center"; c.textBaseline = "alphabetic";
    var y = h * 0.5 + size * 0.36;
    var g = c.createLinearGradient(0, y - size * 0.74, 0, y);
    g.addColorStop(0, "#ffffff"); g.addColorStop(0.5, "#cdeaff"); g.addColorStop(1, "#4b8df0");
    c.shadowColor = "rgba(56,189,248,.9)"; c.shadowBlur = 38;
    c.fillStyle = g; c.fillText(text, w / 2, y);
    c.shadowBlur = 0; c.fillStyle = g; c.fillText(text, w / 2, y);
    return { canvas: cv, aspect: w / h };
  }

  /* ---------------- init ---------------- */
  function init(opts) {
    var canvas = opts.canvas;
    var gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "high-performance" });
    if (!gl) return Promise.resolve(null);

    var fontReady = (document.fonts && document.fonts.load) ? document.fonts.load("800 200px Poppins").catch(function () {}) : Promise.resolve();
    return Promise.all([
      loadImg(BASE + "plano.jpg"), loadImg(BASE + "profundidade.png"), loadImg(BASE + "personagens.png"), fontReady
    ]).then(function (r) {
      var pPlate = program(gl, VS_FULL, FS_PLATE, "plate");
      var pSprite = program(gl, VS_SPRITE, FS_SPRITE, "sprite");
      var pRain = program(gl, VS_FULL, FS_RAIN, "rain");
      if (!pPlate || !pSprite || !pRain) return null;

      var tPlate = tex(gl, r[0], { mip: true });
      var tDepth = tex(gl, r[1], {});
      var tSprites = tex(gl, r[2], { mip: true, premult: true });
      var title = makeTitle(opts.title || "CLEITON");
      var tTitle = tex(gl, title.canvas, { mip: true, premult: true });
      var vao = gl.createVertexArray(); gl.bindVertexArray(vao);

      var st = {
        p: 0, cam: [0, 0], vel: 0, t: 0, rainOff: 0, titleA: 0, rain: 1, haze: 1,
        scale: 1, w: 0, h: 0, vis: [1, 1], cc: [0.5, 0.5], cy0: 0.5, cy1: 0.5, tbox: [0.5, 0.34, 0.9, 0.1],
        frames: 0, acc: 0, live: true
      };
      var dprMax = Math.min(window.devicePixelRatio || 1, opts.maxDpr || 1.75);

      function resize() {
        var cw = canvas.clientWidth || window.innerWidth, ch = canvas.clientHeight || window.innerHeight;
        var k = dprMax * st.scale;
        var pw = Math.round(cw * k), ph = Math.round(ch * k);
        if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
        st.w = pw; st.h = ph;
        var av = cw / ch, over = 1.07;
        if (av < IMG_ASPECT) st.vis = [av / IMG_ASPECT / over, 1 / over];
        else st.vis = [1 / over, IMG_ASPECT / av / over];
        var ty = 0.34;
        st.cy0 = Math.min(1 - st.vis[1] / 2, Math.max(st.vis[1] / 2, ty + 0.05 * st.vis[1]));
        st.cy1 = Math.min(1 - st.vis[1] / 2, Math.max(st.vis[1] / 2, 0.60));
        var tw = 0.9 * st.vis[0];
        var th = tw * IMG_ASPECT / title.aspect;
        st.tbox = [0.5, ty, tw, th];
      }
      resize();

      function setU1(u, n, v) { if (u[n] != null) gl.uniform1f(u[n], v); }
      function setU2(u, n, a, b) { if (u[n] != null) gl.uniform2f(u[n], a, b); }
      function bindTex(unit, t, loc) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc, unit); }
      function ease(x) { return x * x * (3 - 2 * x); }

      function common(u) {
        var p = st.p, dolly = ease(p) * 0.95;
        var cy = st.cy0 + (st.cy1 - st.cy0) * ease(Math.min(1, p * 1.15));
        setU2(u, "uCC", 0.5, cy);
        setU2(u, "uVis", st.vis[0], st.vis[1]);
        setU2(u, "uVP", VP[0], VP[1]);
        setU2(u, "uCam", st.cam[0], st.cam[1]);
        setU1(u, "uDolly", dolly);
        setU1(u, "uTime", st.t);
        setU2(u, "uRes", st.w, st.h);
        return { cy: cy, dolly: dolly };
      }

      function draw() {
        gl.viewport(0, 0, st.w, st.h);
        gl.disable(gl.BLEND);
        // 1) plano + título
        gl.useProgram(pPlate.p);
        var cm = common(pPlate.u);
        bindTex(0, tPlate, pPlate.u.uPlate); bindTex(1, tDepth, pPlate.u.uDepth); bindTex(2, tTitle, pPlate.u.uTitle);
        gl.uniform4f(pPlate.u.uTitleBox, st.tbox[0], st.tbox[1], st.tbox[2], st.tbox[3]);
        setU1(pPlate.u, "uTitleA", st.titleA);
        setU1(pPlate.u, "uTitleD", 0.10 + st.p * 0.35);
        setU1(pPlate.u, "uHaze", st.haze);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

        // 2) personagens (pessoas e táxis) andando com o scroll
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(pSprite.p);
        common(pSprite.u);
        bindTex(0, tSprites, pSprite.u.uSprites);
        var p = st.p;
        for (var i = 0; i < SPRITES.length; i++) {
          var s = SPRITES[i], u = pSprite.u;
          var walk = p * s.walk * 2.3;                       // fração do caminho até o ponto de fuga
          var mx = (VP[0] - s.fx) * walk, my = (VP[1] - s.fy) * walk;
          var bob = 0, sway = 0, boost = 1;
          if (s.kind === "person") {
            var step = Math.sin((p * 150 + s.ph * 3) * 3.14159);
            bob = -Math.abs(step) * 0.0022 * (1 - p * 0.5);
            sway = Math.sin(st.t * 1.4 + s.ph) * 0.0005 + step * 0.0007;
          } else {
            bob = Math.sin(st.t * 9 + s.ph * 5) * 0.00018;       // motor em marcha lenta
            boost = 1.6 + 0.8 * Math.sin(p * 40 + s.ph);          // luz de freio pulsando
          }
          gl.uniform4f(u.uBox, s.x, s.y, s.w, s.h);
          setU1(u, "uD", s.depth);
          setU2(u, "uAnchor", s.fx, s.fy);
          setU2(u, "uMove", mx + sway, my + bob);
          setU1(u, "uMS", 1 - walk * 0.55);
          setU1(u, "uBoost", boost);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }

        // 3) chuva
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.useProgram(pRain.p);
        common(pRain.u);
        setU1(pRain.u, "uRain", st.rain * 0.85);
        setU1(pRain.u, "uRainOff", st.rainOff);
        setU1(pRain.u, "uAspect", st.w / st.h);
        var vps = [(VP[0] - 0.5) / st.vis[0] + 0.5, (VP[1] - cm.cy) / st.vis[1] + 0.5];
        setU2(pRain.u, "uVPs", vps[0], vps[1]);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }

      var last = 0;
      function frame(time) {
        if (!st.live) return;
        var dt = Math.min(0.05, time - last || 0.016); last = time;
        st.t += dt;
        st.rainOff += dt * (0.6 + Math.min(st.vel, 4000) * 0.0016);   // scroll rápido = chuva mais rápida
        draw();
        // qualidade adaptativa: se estiver lento, baixa a resolução
        st.frames++; st.acc += dt;
        if (st.frames === 45) {
          var avg = st.acc / st.frames;
          if (avg > 0.026 && st.scale > 0.55) { st.scale *= 0.8; resize(); }
          st.frames = 0; st.acc = 0;
        }
      }

      return {
        canvas: canvas,
        frame: frame,
        resize: resize,
        setProgress: function (p) { st.p = Math.max(0, Math.min(1, p)); },
        setCam: function (x, y) { st.cam[0] = x; st.cam[1] = y; },
        setVelocity: function (v) { st.vel = Math.abs(v); },
        set: function (k, v) { st[k] = v; },
        get: function (k) { return st[k]; },
        setLive: function (b) { st.live = b; if (b) last = 0; },
        renderOnce: function () { draw(); },
        state: st
      };
    }).catch(function (e) { console.warn("[cidade3d]", e); return null; });
  }

  window.Cidade3D = { init: init };
})();
