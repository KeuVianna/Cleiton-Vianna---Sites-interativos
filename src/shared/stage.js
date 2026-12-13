// Um único canvas WebGL fixo por cima da página desenha várias cenas, cada uma dentro do
// retângulo de um elemento (técnica "uma tela, várias vistas"). Leve e sem vários contextos WebGL.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function createStage({ maxDpr = 2, exposure = 1, tone = THREE.ACESFilmicToneMapping } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'stage3d';
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '5' });
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (e) {
    document.documentElement.classList.add('no-gl');
    return null;
  }
  document.body.appendChild(canvas);
  const coarse = matchMedia('(pointer: coarse)').matches;
  let dpr = Math.min(devicePixelRatio || 1, coarse ? 1.75 : maxDpr);
  renderer.setPixelRatio(dpr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = tone;
  renderer.toneMappingExposure = exposure;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setClearColor(0x000000, 0);
  renderer.setScissorTest(true);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const views = [];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // pad: [cima, direita, baixo, esquerda] em fração do tamanho do elemento. Deixa a cena
  // desenhar além da caixa (vapor, grãos) sem cortar seco na borda.
  function addView(el, { scene, camera, frame, pad = [0, 0, 0, 0] }) {
    scene.environment = scene.environment || envMap;
    const v = { el, scene, camera, frame, pad, visible: false, rect: null };
    views.push(v);
    return v;
  }

  function size() {
    const w = innerWidth, h = innerHeight;
    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) renderer.setSize(w, h, false);
  }

  let last = performance.now(), t = 0, slowFrames = 0;
  function loop() {
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    t += dt;
    size();
    renderer.setScissor(0, 0, innerWidth, innerHeight);
    renderer.setViewport(0, 0, innerWidth, innerHeight);
    renderer.clear(true, true, true);
    for (const v of views) {
      const b = v.el.getBoundingClientRect(), [pt, pr, pb, pl] = v.pad;
      const r = { left: b.left - b.width * pl, top: b.top - b.height * pt, width: b.width * (1 + pl + pr), height: b.height * (1 + pt + pb) };
      r.right = r.left + r.width; r.bottom = r.top + r.height;
      v.rect = r;
      v.visible = r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && r.width > 0;
      if (!v.visible) continue;
      v.camera.aspect = r.width / r.height;
      v.camera.updateProjectionMatrix();
      if (v.frame) v.frame(dt, t, r);
      const y = innerHeight - r.bottom;
      renderer.setViewport(r.left, y, r.width, r.height);
      renderer.setScissor(r.left, y, r.width, r.height);
      renderer.render(v.scene, v.camera);
    }
    // se o aparelho estiver lento, baixa a resolução
    if (dt > 1 / 40) slowFrames++; else slowFrames = Math.max(0, slowFrames - 1);
    if (slowFrames > 90 && dpr > 1) { dpr = Math.max(1, dpr - 0.25); renderer.setPixelRatio(dpr); slowFrames = 0; }
  }
  renderer.setAnimationLoop(loop);
  document.addEventListener('visibilitychange', () => renderer.setAnimationLoop(document.hidden ? null : loop));

  // coordenadas do ponteiro dentro de um elemento, de -1 a 1
  function ndc(e, target) {
    const r = target.rect || target.getBoundingClientRect();
    return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  }

  return { renderer, envMap, addView, ndc, reduce, coarse, THREE };
}

// arrastar para girar (com inércia), usado por várias vistas
export function dragSpin(el, { onTap, onDrag, axisY = true, axisX = true } = {}) {
  const s = { yaw: 0, pitch: 0, vy: 0, vx: 0, dragging: false, moved: 0 };
  let lx = 0, ly = 0;
  el.style.touchAction = axisX ? 'none' : 'pan-y';
  el.addEventListener('pointerdown', (e) => {
    s.dragging = true; s.moved = 0; lx = e.clientX; ly = e.clientY;
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', (e) => {
    if (!s.dragging) return;
    const dx = e.clientX - lx, dy = e.clientY - ly;
    lx = e.clientX; ly = e.clientY;
    s.moved += Math.abs(dx) + Math.abs(dy);
    if (onDrag && onDrag(e) === false) return;
    if (axisY) { s.vy = dx * 0.008; s.yaw += s.vy; }
    if (axisX) { s.vx = dy * 0.006; s.pitch = Math.max(-0.9, Math.min(0.9, s.pitch + s.vx)); }
  });
  const up = (e) => {
    if (!s.dragging) return;
    s.dragging = false;
    if (s.moved < 6 && onTap) onTap(e);
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', () => { s.dragging = false; });
  s.step = (auto = 0) => {
    if (!s.dragging) { s.vy *= 0.94; s.vx *= 0.9; s.yaw += s.vy + auto; s.pitch *= 0.97; }
  };
  return s;
}
