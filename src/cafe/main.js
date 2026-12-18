// Torra & Tempo (projeto fictício): todo o 3D e as interações da página.
import * as THREE from 'three';
import { createStage, dragSpin } from '../shared/stage.js';
import { cursor, magnetic, liveTitle, tilt, scrollVelocity, photos, dragScroll, flyTo } from '../shared/fx.js';
import { words, cascade, countUp } from '../shared/motion.js';

const $ = (s) => document.querySelector(s);
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
cursor('#E2AE75');
magnetic('.btn, .bag, .arts button', 0.25);
liveTitle($('#t1'));
tilt('.shot, .card', 5);
photos();
dragScroll($('#gallery'));

// movimento de entrada (ver src/shared/motion.js): cafeteria é calorosa, então pode ter ritmo e um pouco de brincadeira
words('#t2, #t3, #t4, #t5, #t6', { delay: 120 });
countUp('.facts b');
cascade('.hero .ctas', { step: 90, delay: 320, y: 24 });
cascade('.hero .facts', { step: 90, delay: 420 });
cascade('.opts', { step: 70, delay: 150 });
cascade('#gallery', { step: 110, y: 0, x: 140 });

// item voa até a sacola
addEventListener('cart-add', (e) => {
  const from = e.detail && e.detail.from;
  flyTo(from, $('#bagBtn'), '#C8894D');
  if (from && from.id === 'addBtn') dispatchEvent(new Event('drink-added'));
});

// faixa que acelera com a rolagem
const sv = scrollVelocity();
{
  const tk = $('.ticker div');
  let x = 0;
  if (!REDUCE) (function tick() {
    x -= 0.6 + Math.abs(sv.v) * 6;
    const w = tk.scrollWidth / 2;
    if (-x > w) x += w;
    tk.style.transform = `translateX(${x}px) skewX(${Math.max(-12, Math.min(12, -sv.v * 8))}deg)`;
    requestAnimationFrame(tick);
  })();
}

// prévia com foto que segue o cursor no cardápio
{
  const prev = $('#preview');
  const img = prev.querySelector('img');
  let on = false, x = 0, y = 0, cx = 0, cy = 0;
  document.addEventListener('pointerover', (e) => {
    const it = e.target.closest && e.target.closest('.item[data-img]');
    if (!it || e.pointerType !== 'mouse') return;
    if (!img.src.endsWith(it.dataset.img)) { prev.classList.add('ph--empty'); img.src = it.dataset.img; }
    prev.querySelector('span').textContent = it.querySelector('h3').firstChild.textContent;
    on = true; prev.classList.add('on');
  });
  document.addEventListener('pointerout', (e) => {
    const it = e.target.closest && e.target.closest('.item[data-img]');
    if (it && !it.contains(e.relatedTarget)) { on = false; prev.classList.remove('on'); }
  });
  img.addEventListener('error', () => prev.classList.add('ph--empty'));
  img.addEventListener('load', () => prev.classList.remove('ph--empty'));
  addEventListener('pointermove', (e) => { x = e.clientX; y = e.clientY; }, { passive: true });
  (function tick() {
    cx += (x - cx) * 0.14; cy += (y - cy) * 0.14;
    prev.style.transform = `translate(${cx + 24}px, ${cy - 110}px) rotate(${(x - cx) * 0.05}deg)`;
    requestAnimationFrame(tick);
  })();
}

// mapa das mesas na reserva
{
  const plan = $('#plan');
  const TABLES = [
    [70, 70, 2, 'janela'], [170, 70, 2, 'janela'], [270, 70, 2, 'janela'], [370, 70, 4, 'janela'],
    [90, 185, 4, 'salão'], [210, 185, 4, 'salão'], [330, 185, 6, 'salão'],
    [80, 290, 2, 'varanda'], [180, 290, 2, 'varanda'], [300, 290, 4, 'balcão']
  ];
  const busy = new Set([1, 5, 8]);
  const NS = 'http://www.w3.org/2000/svg';
  TABLES.forEach(([x, y, n, area], i) => {
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('class', 'tb' + (busy.has(i) ? ' busy' : ''));
    g.setAttribute('transform', `translate(${x} ${y})`);
    g.setAttribute('tabindex', busy.has(i) ? '-1' : '0');
    g.setAttribute('role', 'button');
    g.setAttribute('aria-label', `Mesa ${i + 1}, ${n} lugares, ${area}${busy.has(i) ? ', ocupada' : ''}`);
    g.dataset.i = i;
    const r = n > 4 ? 30 : n > 2 ? 24 : 18;
    let seats = '';
    for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2 - Math.PI / 2; seats += `<circle class="seat" cx="${Math.cos(a) * (r + 10)}" cy="${Math.sin(a) * (r + 10)}" r="6"/>`; }
    g.innerHTML = `${seats}<circle class="top" r="${r}"/><text y="4" text-anchor="middle">${i + 1}</text>`;
    plan.appendChild(g);
  });
  const sel = $('#tableSel');
  const choose = (g) => {
    if (!g || g.classList.contains('busy')) return;
    plan.querySelectorAll('.tb').forEach((t) => t.classList.toggle('on', t === g));
    const [, , n, area] = TABLES[+g.dataset.i];
    sel.value = `Mesa ${+g.dataset.i + 1} · ${n} lugares · ${area}`;
    sel.dispatchEvent(new Event('change'));
  };
  plan.addEventListener('click', (e) => choose(e.target.closest('.tb')));
  plan.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(e.target.closest('.tb')); } });
}

// ======================= 3D =======================
const stage = createStage({ exposure: 1.05 });
if (stage) document.documentElement.classList.add('gl');
if (stage) {
  const { ndc, reduce } = stage;
  const ray = new THREE.Raycaster();
  const V = (x, y) => new THREE.Vector2(x, y);
  const ceramic = new THREE.MeshPhysicalMaterial({ color: 0xf5efe6, roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.08, sheen: 0.3, sheenColor: new THREE.Color(0xffe8d0) });

  function warmLights(scene, k = 1) {
    scene.add(new THREE.HemisphereLight(0xffe6cc, 0x2a1810, 0.55 * k));
    const key = new THREE.DirectionalLight(0xffd9b0, 2.6 * k);
    key.position.set(-3.5, 6, 3);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -3.5, right: 3.5, top: 3.5, bottom: -3.5, near: 1, far: 20 });
    key.shadow.radius = 6;
    key.shadow.bias = -0.0005;
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xff9a5c, 1.6 * k);
    rim.position.set(4, 2.5, -4);
    scene.add(rim);
    return key;
  }
  function shadowFloor(scene, op = 0.3) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.ShadowMaterial({ opacity: op }));
    f.rotation.x = -Math.PI / 2; f.receiveShadow = true; scene.add(f); return f;
  }
  const steamFrag = `uniform float uTime; uniform float uWind; uniform float uAmt; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
    float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
    float fbm(vec2 p){ float s=0., a=.5; for(int i=0;i<5;i++){ s+=a*n(p); p*=2.03; a*=.5; } return s; }
    void main(){
      vec2 uv = vUv;
      uv.x += (fbm(vec2(uv.y*2.0 - uTime*0.25, 1.7)) - 0.5) * 0.6 * uv.y - uWind * uv.y * uv.y;
      float f = fbm(vec2(uv.x*3.0, uv.y*2.2 - uTime*0.45));
      float mask = smoothstep(0.0, 0.18, uv.y) * smoothstep(1.0, 0.45, uv.y) * smoothstep(0.5, 0.12, abs(uv.x-0.5));
      float a = smoothstep(0.48, 0.78, f) * mask * 0.55 * uAmt;
      gl_FragColor = vec4(vec3(1.0, 0.97, 0.93), a);
    }`;
  const steamMat = (amt = 1) => new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uWind: { value: 0 }, uAmt: { value: amt } }, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: steamFrag
  });

  // ---------- grão de café (geometria compartilhada) ----------
  function beanGeometry(detail = 32) {
    const g = new THREE.SphereGeometry(1, detail * 2, detail * 1.5);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      x *= 1; y *= 0.66; z *= 1.36;
      // lado chato com o sulco em "S"
      if (y > 0) {
        y *= 0.75;
        const s = Math.sin(z * 2.4) * 0.07;
        y -= 0.2 * Math.exp(-Math.pow((x - s) / 0.085, 2)) * Math.min(1, (1.36 - Math.abs(z)) * 2.2);
      }
      p.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    return g;
  }

  // ================= 1) XÍCARA (abertura) =================
  {
    const el = $('#cup3d');
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
    warmLights(scene);
    shadowFloor(scene, 0.34);
    const cup = new THREE.Group();
    const body = new THREE.Mesh(new THREE.LatheGeometry([
      V(0, 0), V(0.5, 0), V(0.56, 0.03), V(0.6, 0.12), V(0.7, 0.45), V(0.82, 0.85), V(0.9, 1.1), V(0.93, 1.2), V(0.92, 1.235),
      V(0.89, 1.24), V(0.86, 1.18), V(0.79, 0.9), V(0.67, 0.5), V(0.56, 0.18), V(0, 0.14)
    ], 128), ceramic);
    body.castShadow = body.receiveShadow = true;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.065, 24, 72, Math.PI * 1.15), ceramic);
    handle.rotation.z = -Math.PI * 0.575;
    handle.position.set(0.82, 0.68, 0);
    handle.castShadow = true;
    const saucer = new THREE.Mesh(new THREE.LatheGeometry([
      V(0, 0), V(0.75, 0), V(0.8, 0.02), V(1.25, 0.08), V(1.55, 0.17), V(1.6, 0.21), V(1.56, 0.23), V(1.25, 0.13), V(0.85, 0.09), V(0, 0.09)
    ], 128), ceramic);
    saucer.position.y = -0.09;
    saucer.castShadow = saucer.receiveShadow = true;
    const spoon = new THREE.Group();
    {
      const steel = new THREE.MeshPhysicalMaterial({ color: 0xd9d4cc, metalness: 1, roughness: 0.18 });
      const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.14, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), steel);
      bowl.scale.set(1, 0.3, 1.5); bowl.rotation.x = Math.PI;
      const stem = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.75, 6, 12), steel);
      stem.rotation.x = Math.PI / 2; stem.position.z = 0.55;
      spoon.add(bowl, stem);
      spoon.position.set(0.25, 0.08, 1.05); spoon.rotation.y = 0.5;
      spoon.traverse((m) => { m.castShadow = true; });
    }
    cup.add(body, handle, saucer, spoon);
    cup.position.y = 0.09;

    // latte art: base de crema + desenho animado + traços do usuário
    const S = 1024;
    const art = document.createElement('canvas'); art.width = art.height = S;
    const ctx = art.getContext('2d');
    const strokes = document.createElement('canvas'); strokes.width = strokes.height = S;
    const sctx = strokes.getContext('2d');
    const base = document.createElement('canvas'); base.width = base.height = S;
    {
      const c = base.getContext('2d');
      const g = c.createRadialGradient(S / 2, S / 2, S * 0.05, S / 2, S / 2, S / 2);
      g.addColorStop(0, '#7A4524'); g.addColorStop(0.5, '#64361B'); g.addColorStop(0.85, '#3E1F0E'); g.addColorStop(1, '#241108');
      c.fillStyle = g; c.fillRect(0, 0, S, S);
      for (let i = 0; i < 14000; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '255,230,200' : '60,30,15'},${Math.random() * 0.07})`; c.fillRect(Math.random() * S, Math.random() * S, 2, 2); }
    }
    const MILK = '#F3E2C7', CREMA = '#6A3A1C';
    const heartPath = (c, x, y, w, h) => {
      c.beginPath();
      c.moveTo(x, y + h * 0.55);
      c.bezierCurveTo(x - w * 0.9, y + h * 0.1, x - w * 0.75, y - h * 0.6, x, y - h * 0.25);
      c.bezierCurveTo(x + w * 0.75, y - h * 0.6, x + w * 0.9, y + h * 0.1, x, y + h * 0.55);
      c.fill();
    };
    const ease = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
    // cada desenho é uma função do progresso p (0..1)
    const DESIGNS = {
      coracao(c, p) {
        const k = ease(p / 0.75);
        c.fillStyle = MILK;
        c.beginPath(); c.arc(S / 2, S * 0.52, 300 * k, 0, Math.PI * 2); c.fill();
        if (p > 0.7) {
          const q = ease((p - 0.7) / 0.3);
          c.fillStyle = CREMA; heartPath(c, S / 2, S * 0.3, 90 * q, 120 * q);
          c.fillStyle = MILK;
          c.beginPath(); c.moveTo(S / 2 - 210 * q, S * 0.62); c.quadraticCurveTo(S / 2, S * 0.75, S / 2, S * 0.52 + 380 * q); c.quadraticCurveTo(S / 2, S * 0.75, S / 2 + 210 * q, S * 0.62); c.fill();
          c.strokeStyle = CREMA; c.lineWidth = 8; c.lineCap = 'round';
          c.beginPath(); c.moveTo(S / 2, S * 0.24); c.lineTo(S / 2, S * 0.24 + 560 * q); c.stroke();
        }
      },
      tulipa(c, p) {
        const parts = [[150, 330, 230], [40, 260, 170], [-55, 190, 130], [-130, 130, 95]];
        c.save(); c.translate(S / 2, S * 0.53); c.scale(1.35, 1.35);
        parts.forEach(([y, w, h], i) => {
          const k = ease((p * 1.25 - i * 0.22) / 0.35);
          if (k <= 0) return;
          const push = parts.slice(i + 1).reduce((s, _, j) => s + ease((p * 1.25 - (i + 1 + j) * 0.22) / 0.35) * 18, 0);
          c.fillStyle = CREMA; heartPath(c, 0, y - push - 30, w * 0.8 * k, h * 0.7 * k);
          c.fillStyle = MILK; heartPath(c, 0, y - push, w * k, h * k);
        });
        if (p > 0.85) { const q = ease((p - 0.85) / 0.15); c.strokeStyle = CREMA; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, -220); c.lineTo(0, -220 + 480 * q); c.stroke(); }
        c.restore();
      },
      roseta(c, p) {
        c.save(); c.translate(S / 2, S * 0.5);
        const n = 11;
        for (let i = 0; i < n; i++) {
          const k = ease((p * 1.2 - i * 0.07) / 0.2);
          if (k <= 0) continue;
          const y = 300 - i * 50, w = (300 - i * 20) * k, h = 44 * k;
          c.fillStyle = MILK;
          c.beginPath(); c.ellipse(-w * 0.28, y, w * 0.42, h, -0.35, 0, Math.PI * 2); c.fill();
          c.beginPath(); c.ellipse(w * 0.28, y, w * 0.42, h, 0.35, 0, Math.PI * 2); c.fill();
          c.fillStyle = CREMA;
          c.beginPath(); c.ellipse(0, y - 18, w * 0.5, h * 0.35, 0, 0, Math.PI * 2); c.fill();
        }
        if (p > 0.8) { const q = ease((p - 0.8) / 0.2); c.fillStyle = MILK; heartPath(c, 0, -260, 80 * q, 70 * q); c.strokeStyle = MILK; c.lineWidth = 12; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, -270); c.lineTo(0, -270 + 640 * q); c.stroke(); }
        c.restore();
      },
      nenhum() {}
    };
    let design = 'tulipa', dp = 0;
    const tex = new THREE.CanvasTexture(art);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    function compose() {
      ctx.drawImage(base, 0, 0);
      DESIGNS[design](ctx, dp);
      ctx.drawImage(strokes, 0, 0);
      tex.needsUpdate = true;
    }
    const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.855, 96), new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.35, clearcoat: 0.5, clearcoatRoughness: 0.2, envMapIntensity: 0.35 }));
    coffee.rotation.x = -Math.PI / 2;
    coffee.position.y = 1.1;
    cup.add(coffee);
    scene.add(cup);
    compose();

    const steam = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.6), steamMat());
    steam.position.set(0, 2.45, 0);
    scene.add(steam);

    const beanGeo = beanGeometry(26);
    const beanMat = new THREE.MeshPhysicalMaterial({ color: 0x4a2716, roughness: 0.36, clearcoat: 0.6, clearcoatRoughness: 0.35 });
    const beans = [];
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(beanGeo, beanMat);
      const a = (i / 16) * Math.PI * 2 + Math.random() * 0.3;
      m.userData = { a, r: 1.75 + Math.random() * 0.55, y: 0.5 + Math.random() * 1.9, s: 0.15 + Math.random() * 0.25, ph: Math.random() * 6, off: new THREE.Vector3(), vel: new THREE.Vector3(), spin: 0, jump: 0 };
      m.scale.setScalar(0.13 + Math.random() * 0.07);
      m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      m.castShadow = true;
      scene.add(m);
      beans.push(m);
    }

    // interação: pintar no café, girar a xícara, empurrar e tocar grãos
    let painting = false, lastUV = null;
    const pointer = new THREE.Vector2(-9, -9);
    const pWorld = new THREE.Vector3(99, 99, 99);
    let wind = 0, lastPX = null;
    let view;
    function hitCoffee(e) {
      if (!view || !view.rect) return null;
      ray.setFromCamera(ndc(e, view), camera);
      const h = ray.intersectObject(coffee)[0];
      return h ? h.uv : null;
    }
    function paint(uv) {
      const x = uv.x * S, y = (1 - uv.y) * S;
      sctx.fillStyle = MILK;
      sctx.strokeStyle = MILK;
      sctx.lineCap = 'round';
      sctx.shadowColor = 'rgba(246,232,210,.6)'; sctx.shadowBlur = 16;
      if (lastUV) {
        const lx = lastUV.x * S, ly = (1 - lastUV.y) * S;
        const d = Math.hypot(x - lx, y - ly);
        sctx.lineWidth = Math.max(10, 46 - d * 0.6);
        sctx.beginPath(); sctx.moveTo(lx, ly); sctx.lineTo(x, y); sctx.stroke();
      } else { sctx.beginPath(); sctx.arc(x, y, 26, 0, Math.PI * 2); sctx.fill(); }
      lastUV = uv.clone();
      compose();
    }
    const spin = dragSpin(el, {
      axisX: false,
      onDrag(e) { if (painting) { const uv = hitCoffee(e); if (uv) paint(uv); return false; } },
      onTap(e) {
        if (!view || !view.rect) return;
        ray.setFromCamera(ndc(e, view), camera);
        const b = ray.intersectObjects(beans)[0];
        if (b) { const u = b.object.userData; u.spin = 18; u.jump = 1; }
      }
    });
    let drawMode = false;
    const drawBtn = $('#drawBtn');
    drawBtn.addEventListener('click', () => {
      drawMode = !drawMode;
      drawBtn.setAttribute('aria-pressed', String(drawMode));
      el.classList.toggle('drawing', drawMode);
    });
    if (stage.coarse) $('#cupTip').textContent = 'toque em ✍ Desenhar e risque o café com o dedo';
    else drawBtn.hidden = true;
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' && !drawMode) return;
      const uv = hitCoffee(e);
      if (uv) { painting = true; lastUV = null; paint(uv); el.dataset.cursor = 'desenhe'; }
    });
    addEventListener('pointerup', () => { painting = false; lastUV = null; });
    el.addEventListener('pointermove', (e) => {
      if (view && view.rect) pointer.copy(ndc(e, view));
      if (lastPX !== null) wind += (e.clientX - lastPX) * 0.004;
      lastPX = e.clientX;
      el.dataset.cursor = hitCoffee(e) ? 'desenhe' : 'girar';
    });
    el.addEventListener('pointerleave', () => { pointer.set(-9, -9); lastPX = null; });

    // botões de desenho
    document.querySelectorAll('[data-art]').forEach((b) => b.addEventListener('click', () => {
      document.querySelectorAll('[data-art]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      if (b.dataset.art === 'limpar') { sctx.clearRect(0, 0, S, S); design = 'nenhum'; compose(); return; }
      sctx.clearRect(0, 0, S, S);
      design = b.dataset.art; dp = 0;
    }));

    const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
    addEventListener('pointermove', (e) => { mouse.x = e.clientX / innerWidth - 0.5; mouse.y = e.clientY / innerHeight - 0.5; }, { passive: true });
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    view = stage.addView(el, {
      scene, camera, pad: [0.22, 0.3, 0.05, 0.3],
      frame(dt, t, r) {
        const portrait = r.width / r.height < 0.9;
        const far = portrait ? 1.25 : 1;
        camera.position.set(0, 4.4 * far, 7.6 * far);
        camera.lookAt(0, 1.05, 0);
        if (dp < 1) { dp = Math.min(1, dp + dt / (reduce ? 0.01 : 2.4)); compose(); }
        spin.step(painting || reduce ? 0 : dt * 0.15);
        const sc = Math.min(1, scrollY / innerHeight);
        mouse.sx += (mouse.x - mouse.sx) * 0.05;
        mouse.sy += (mouse.y - mouse.sy) * 0.05;
        cup.rotation.y = spin.yaw + sc * 1.2;
        cup.rotation.x = painting ? cup.rotation.x * 0.9 : mouse.sy * 0.2 + sc * 0.25;
        cup.rotation.z = painting ? cup.rotation.z * 0.9 : -mouse.sx * 0.1;
        wind *= 0.95;
        const sm = steam.material.uniforms;
        sm.uTime.value = t; sm.uWind.value = Math.max(-1.2, Math.min(1.2, wind));
        steam.quaternion.copy(camera.quaternion);
        ray.setFromCamera(pointer, camera);
        ray.ray.intersectPlane(plane, pWorld) || pWorld.set(99, 99, 99);
        beans.forEach((b) => {
          const u = b.userData;
          const a = u.a + t * u.s * 0.4;
          const home = new THREE.Vector3(Math.cos(a) * u.r, u.y + Math.sin(t * 0.8 + u.ph) * 0.18 - sc * 1.5, Math.sin(a) * u.r * 0.6);
          const d = home.clone().add(u.off).sub(pWorld); d.z = 0;
          const dist = d.length();
          if (dist < 1.1) u.vel.addScaledVector(d.normalize(), (1.1 - dist) * 0.6);
          u.vel.addScaledVector(u.off, -0.08);
          u.vel.multiplyScalar(0.86);
          u.off.add(u.vel);
          u.jump = Math.max(0, u.jump - dt * 1.6);
          b.position.copy(home).add(u.off);
          b.position.y += Math.sin(u.jump * Math.PI) * 0.8;
          u.spin *= 0.95;
          b.rotation.x += dt * (u.s + u.spin);
          b.rotation.y += dt * (u.s * 0.7 + u.spin * 0.6);
        });
      }
    });
  }

  // ================= 2) COPO DO "MONTE SEU CAFÉ" =================
  {
    const el = $('#glass3d');
    el.dataset.cursor = 'girar';
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
    warmLights(scene, 1.05);
    shadowFloor(scene, 0.22);
    const root = new THREE.Group();
    scene.add(root);
    const H = 2.6, R0 = 0.62, R1 = 0.86, WALL = 0.05;
    const rAt = (y) => R0 + (R1 - R0) * (y / H);
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.2, clearcoat: 1, envMapIntensity: 2.2, side: THREE.DoubleSide, depthWrite: false });
    const glass = new THREE.Mesh(new THREE.LatheGeometry([
      V(0, 0), V(R0 - 0.02, 0), V(R0, 0.02), V(R1, H), V(R1 - WALL, H), V(R0 - WALL, 0.22), V(0, 0.22)
    ], 96), glassMat);
    glass.renderOrder = 5;
    const baseGlass = new THREE.Mesh(new THREE.CylinderGeometry(R0 - 0.02, R0 - 0.02, 0.22, 64), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, transparent: true, opacity: 0.35, clearcoat: 1, envMapIntensity: 2 }));
    baseGlass.position.y = 0.11;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R1 - WALL / 2, 0.02, 12, 96), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, transparent: true, opacity: 0.7 }));
    rim.rotation.x = Math.PI / 2; rim.position.y = H;
    root.add(baseGlass, glass, rim);

    const M = {
      coffee: new THREE.MeshPhysicalMaterial({ color: 0x2a130a, roughness: 0.12, clearcoat: 1 }),
      cold: new THREE.MeshPhysicalMaterial({ color: 0x1c0d06, roughness: 0.1, clearcoat: 1, transparent: true, opacity: 0.94 }),
      syrup: new THREE.MeshPhysicalMaterial({ color: 0xa65a17, roughness: 0.15, clearcoat: 1 }),
      milk: new THREE.MeshPhysicalMaterial({ color: 0xd9b48a, roughness: 0.4, sheen: 0.5 }),
      foam: new THREE.MeshPhysicalMaterial({ color: 0xfff4e6, roughness: 0.85, sheen: 1, sheenColor: new THREE.Color(0xffffff) }),
      crema: new THREE.MeshPhysicalMaterial({ color: 0xb06a33, roughness: 0.6 })
    };
    const layers = ['coffee', 'syrup', 'milk', 'foam'].map((k) => {
      const m = new THREE.Mesh(new THREE.BufferGeometry(), M[k]);
      m.userData = { k, h: 0, target: 0 };
      root.add(m);
      return m;
    });
    // gelo
    const iceMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.08, transparent: true, opacity: 0.45, clearcoat: 1, envMapIntensity: 2.5 });
    const ice = [];
    for (let i = 0; i < 5; i++) {
      const g = new THREE.BoxGeometry(0.34, 0.34, 0.34, 3, 3, 3);
      const p = g.attributes.position, v = new THREE.Vector3();
      for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k); const n = v.clone().normalize().multiplyScalar(0.21); v.lerp(n, 0.35); p.setXYZ(k, v.x, v.y, v.z); }
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, iceMat);
      m.userData = { ph: Math.random() * 6, x: (Math.random() - 0.5) * 0.7, z: (Math.random() - 0.5) * 0.7, y: 0.6 + i * 0.36 };
      m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      m.scale.setScalar(0);
      root.add(m); ice.push(m);
    }
    // chantilly em espiral
    const creamMat = new THREE.MeshPhysicalMaterial({ color: 0xfffaf2, roughness: 0.55, sheen: 1, sheenColor: new THREE.Color(0xffffff) });
    const pts = [];
    for (let i = 0; i <= 160; i++) { const t = i / 160, a = t * Math.PI * 2 * 3.2, r = 0.62 * (1 - t) + 0.04; pts.push(new THREE.Vector3(Math.cos(a) * r, t * 0.75, Math.sin(a) * r)); }
    const cream = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 400, 0.15, 20, false), creamMat);
    cream.castShadow = true;
    cream.scale.setScalar(0);
    root.add(cream);
    // calda de caramelo
    const drizPts = [];
    for (let i = 0; i <= 80; i++) { const t = i / 80; drizPts.push(new THREE.Vector3((t - 0.5) * 1.3, Math.sin(t * Math.PI) * 0.05, Math.sin(t * Math.PI * 7) * 0.42 * (1 - Math.abs(t - 0.5))) ); }
    const driz = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(drizPts), 200, 0.035, 8, false), M.syrup);
    driz.scale.setScalar(0);
    root.add(driz);
    // canela
    const cin = new THREE.InstancedMesh(new THREE.SphereGeometry(0.018, 6, 4), new THREE.MeshStandardMaterial({ color: 0x7a3e17, roughness: 1 }), 160);
    {
      const d = new THREE.Object3D();
      for (let i = 0; i < 160; i++) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 0.72; d.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); d.updateMatrix(); cin.setMatrixAt(i, d.matrix); }
    }
    cin.scale.setScalar(0);
    root.add(cin);

    let drink = window.__drink || { base: 'esp', milk: 'none', extra: [], size: 'M' };
    let sizeK = 1, hop = 0;
    function plan() {
      const milk = drink.milk !== 'none', ex = new Set(drink.extra);
      let coffee = drink.base === 'esp' ? 26 : drink.base === 'coado' ? 70 : 62;
      if (ex.has('shot')) coffee += 10;
      if (milk && drink.base === 'esp') coffee = 22;
      const t = { coffee, syrup: ex.has('caramelo') ? 8 : 0, milk: milk ? (drink.base === 'esp' ? 46 : 18) : 0, foam: milk && drink.base !== 'cold' ? 12 : drink.base === 'esp' && !milk ? 5 : 0 };
      layers.forEach((m) => { m.userData.target = t[m.userData.k] / 100; });
      layers[0].material = drink.base === 'cold' ? M.cold : M.coffee;
      layers[3].material = drink.base === 'esp' && !milk ? M.crema : M.foam;
      M.milk.color.set(drink.base === 'cold' ? 0xc49a70 : drink.milk === 'aveia' ? 0xdcbf98 : 0xd9b48a);
    }
    addEventListener('drink', (e) => { drink = e.detail; plan(); });
    addEventListener('drink-added', () => { hop = 1; });
    plan();

    const spin = dragSpin(el, { axisX: false });
    el.dataset.cursor = 'girar';
    const tgtScale = { P: 0.86, M: 1, G: 1.12 };
    stage.addView(el, {
      scene, camera,
      frame(dt, t, r) {
        camera.position.set(0, 3.6, 11.5);
        camera.lookAt(0, 1.55, 0);
        spin.step(reduce ? 0 : dt * 0.25);
        sizeK += (tgtScale[drink.size] - sizeK) * 0.12;
        hop = Math.max(0, hop - dt * 1.4);
        root.scale.setScalar(sizeK);
        root.rotation.y = spin.yaw + Math.sin(hop * Math.PI * 2) * 0.6;
        root.position.y = Math.sin(hop * Math.PI) * 0.6;
        // camadas
        let y = 0.22;
        const inner = H - 0.32;
        layers.forEach((m) => {
          const u = m.userData;
          u.h += (u.target - u.h) * Math.min(1, dt * 6);
          const hh = u.h * inner;
          m.visible = hh > 0.005;
          if (m.visible && Math.abs(u.lastH - hh) > 0.0005 || u.lastY !== y) {
            m.geometry.dispose();
            const r0 = rAt(y) - WALL - 0.008, r1 = rAt(y + hh) - WALL - 0.008;
            m.geometry = new THREE.CylinderGeometry(r1, r0, Math.max(0.001, hh), 64);
            m.position.y = y + hh / 2;
            u.lastH = hh; u.lastY = y;
          }
          y += hh;
        });
        const topY = y;
        const ex = new Set(drink.extra);
        const cold = drink.base === 'cold';
        ice.forEach((m, i) => {
          const u = m.userData;
          const want = cold ? 1 : 0;
          m.scale.setScalar(m.scale.x + (want - m.scale.x) * 0.15);
          m.visible = m.scale.x > 0.01;
          m.position.set(u.x, Math.min(u.y, topY - 0.15) + Math.sin(t * 1.2 + u.ph) * 0.03, u.z);
          m.rotation.y += dt * 0.2;
        });
        const grow = (obj, on) => { const s = obj.scale.x + ((on ? 1 : 0) - obj.scale.x) * 0.14; obj.scale.setScalar(s); obj.visible = s > 0.01; };
        grow(cream, ex.has('chantilly'));
        cream.position.y = topY - 0.05;
        grow(driz, ex.has('caramelo'));
        driz.position.y = topY + (ex.has('chantilly') ? 0.62 : 0.02);
        driz.scale.y = 1;
        grow(cin, ex.has('canela'));
        cin.position.y = topY + (ex.has('chantilly') ? 0.78 : 0.01);
      }
    });
  }

  // ================= 3) GRÃO NA TORRA =================
  {
    const el = $('#bean3d');
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    scene.add(new THREE.HemisphereLight(0xffe2c4, 0x1a0c06, 0.35));
    const key = new THREE.DirectionalLight(0xffd2a0, 2.1);
    key.position.set(-3, 4, 4); scene.add(key);
    const rim = new THREE.DirectionalLight(0xff8a40, 2.2);
    rim.position.set(4, 1, -3); scene.add(rim);
    const bump = document.createElement('canvas'); bump.width = bump.height = 256;
    {
      const c = bump.getContext('2d'); c.fillStyle = '#808080'; c.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 9000; i++) { const v = 100 + Math.random() * 60 | 0; c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2, 1 + Math.random() * 2); }
    }
    const bumpTex = new THREE.CanvasTexture(bump); bumpTex.wrapS = bumpTex.wrapT = THREE.RepeatWrapping; bumpTex.repeat.set(3, 3);
    const mat = new THREE.MeshPhysicalMaterial({ color: 0x9a6038, roughness: 0.6, clearcoat: 0, clearcoatRoughness: 0.35, bumpMap: bumpTex, bumpScale: 0.6, envMapIntensity: 0.3 });
    const bean = new THREE.Mesh(beanGeometry(64), mat);
    bean.scale.setScalar(1.1);
    scene.add(bean);
    const smoke = new THREE.Mesh(new THREE.PlaneGeometry(3, 4), steamMat(0));
    smoke.position.set(0, 2.2, -0.5);
    scene.add(smoke);
    // casquinhas que soltam do grão
    const chaff = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.08, 0.05), new THREE.MeshStandardMaterial({ color: 0xc9a27a, side: THREE.DoubleSide, roughness: 1 }), 60);
    const cp = Array.from({ length: 60 }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0 }));
    scene.add(chaff);
    const dmy = new THREE.Object3D();
    const STOPS = [[0, 0xb08455, 0.8, 0], [35, 0x7a4524, 0.6, 0.1], [68, 0x3f1f0e, 0.45, 0.35], [100, 0x1a0b05, 0.3, 0.75]];
    const cA = new THREE.Color(), cB = new THREE.Color();
    let roast = 45, lastRoast = 45, kick = 0;
    const lbl = $('#crackLbl');
    function crack(text) {
      kick = 1;
      lbl.textContent = text; lbl.classList.remove('on'); void lbl.offsetWidth; lbl.classList.add('on');
      cp.forEach((c) => { c.life = 1 + Math.random(); c.p.set((Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1, (Math.random() - 0.5) * 1.6); c.v.set((Math.random() - 0.5) * 3, Math.random() * 3 + 1, (Math.random() - 0.5) * 3); });
    }
    const input = $('#roast');
    input.addEventListener('input', () => {
      roast = +input.value;
      if ((lastRoast < 35 && roast >= 35) || (lastRoast > 35 && roast <= 35)) crack('Primeiro crack');
      if ((lastRoast < 68 && roast >= 68) || (lastRoast > 68 && roast <= 68)) crack('Segundo crack');
      lastRoast = roast;
    });
    const spin = dragSpin(el);
    el.dataset.cursor = 'girar';
    stage.addView(el, {
      scene, camera,
      frame(dt, t) {
        camera.position.set(0, 0.6, 6.4);
        camera.lookAt(0, 0, 0);
        let i = 0; while (i < STOPS.length - 2 && roast > STOPS[i + 1][0]) i++;
        const a = STOPS[i], b = STOPS[i + 1], f = (roast - a[0]) / (b[0] - a[0]);
        cA.set(a[1]); cB.set(b[1]);
        mat.color.lerp(cA.lerp(cB, f), 0.15);
        mat.roughness += (a[2] + (b[2] - a[2]) * f - mat.roughness) * 0.15;
        mat.clearcoat += (a[3] + (b[3] - a[3]) * f - mat.clearcoat) * 0.15;
        spin.step(reduce ? 0 : dt * 0.35);
        kick = Math.max(0, kick - dt * 2.5);
        bean.rotation.set(0.5 + spin.pitch + Math.sin(t * 0.7) * 0.1, spin.yaw, Math.sin(t * 0.5) * 0.15 + Math.sin(kick * 30) * kick * 0.12);
        bean.scale.setScalar(1.1 * (1 + Math.sin(kick * Math.PI) * 0.08));
        const sm = smoke.material.uniforms;
        sm.uTime.value = t;
        sm.uAmt.value += (Math.max(0, (roast - 55) / 45) * 1.3 - sm.uAmt.value) * 0.05;
        smoke.quaternion.copy(camera.quaternion);
        cp.forEach((c, k) => {
          if (c.life > 0) { c.life -= dt; c.v.y -= 4 * dt; c.p.addScaledVector(c.v, dt); }
          dmy.position.copy(c.p); dmy.rotation.set(t * 3 + k, t * 2, 0);
          dmy.scale.setScalar(c.life > 0 ? Math.min(1, c.life) : 0);
          dmy.updateMatrix(); chaff.setMatrixAt(k, dmy.matrix);
        });
        chaff.instanceMatrix.needsUpdate = true;
      }
    });
  }
}
