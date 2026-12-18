// Pulso Academia (projeto fictício): kettlebell e boneco de treino em 3D, mais as interações da página.
import * as THREE from 'three';
import { createStage, dragSpin } from '../shared/stage.js';
import { cursor, magnetic, liveTitle, tilt, scrollVelocity, photos, dragScroll } from '../shared/fx.js';

const $ = (s) => document.querySelector(s);
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
cursor('#C8F31D');
magnetic('.btn', 0.22);
liveTitle($('#t1'));
tilt('.pcard, .shot', 5);
photos();
dragScroll($('#gallery'));

// faixa que acelera com a rolagem e batimentos que sobem com a velocidade
const sv = scrollVelocity();
{
  const tk = $('.ticker div');
  const bpmEl = $('#bpm'), bpmN = $('#bpmN');
  let x = 0, bpm = 72, shown = 72;
  if (!REDUCE) (function tick() {
    x -= 0.7 + Math.abs(sv.v) * 6;
    const w = tk.scrollWidth / 2;
    if (-x > w) x += w;
    tk.style.transform = `translateX(${x}px) skewX(${Math.max(-12, Math.min(12, -sv.v * 8))}deg)`;
    // o coração acelera quando a página corre e volta ao repouso aos poucos
    const want = 72 + Math.min(110, Math.abs(sv.v) * 60);
    bpm += (want - bpm) * (want > bpm ? 0.08 : 0.01);
    const r = Math.round(bpm);
    if (r !== shown) { shown = r; bpmN.textContent = r; bpmEl.style.setProperty('--bpm', r); }
    requestAnimationFrame(tick);
  })();
}

// confete ao confirmar a aula grátis
addEventListener('booked', (e) => {
  if (REDUCE) return;
  const from = e.detail && e.detail.from;
  const r = from ? from.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 };
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const COLORS = ['#C8F31D', '#0D0E10', '#FF5A36', '#FFFFFF', '#DDFF66'];
  for (let i = 0; i < 60; i++) {
    const p = document.createElement('i');
    const s = 6 + Math.random() * 6;
    p.style.cssText = `position:fixed;left:${cx}px;top:${cy}px;width:${s}px;height:${s * 0.6}px;background:${COLORS[i % 5]};border-radius:2px;z-index:9998;pointer-events:none`;
    document.body.appendChild(p);
    const a = Math.random() * Math.PI * 2, v = 120 + Math.random() * 260;
    const dx = Math.cos(a) * v, dy = Math.sin(a) * v - 160;
    p.animate([
      { transform: 'translate(0,0) rotate(0)', opacity: 1 },
      { transform: `translate(${dx}px, ${dy + 380}px) rotate(${Math.random() * 900}deg)`, opacity: 0 }
    ], { duration: 1300 + Math.random() * 700, easing: 'cubic-bezier(.2,.6,.4,1)' }).onfinish = () => p.remove();
  }
});

// perguntas frequentes abrem e fecham com animação de altura
document.querySelectorAll('.faq details').forEach((d) => {
  const sum = d.querySelector('summary'), body = d.querySelector('p');
  sum.addEventListener('click', (e) => {
    if (REDUCE) return;
    e.preventDefault();
    if (d.open) {
      body.animate([{ height: body.offsetHeight + 'px', opacity: 1 }, { height: '0px', opacity: 0 }], { duration: 320, easing: 'cubic-bezier(.3,.7,.2,1)' }).onfinish = () => { d.open = false; };
    } else {
      d.open = true;
      body.animate([{ height: '0px', opacity: 0 }, { height: body.offsetHeight + 'px', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.3,.7,.2,1)' });
    }
  });
});

// ======================= 3D =======================
const stage = createStage({ exposure: 1.05, tone: THREE.NeutralToneMapping });
if (stage) document.documentElement.classList.add('gl');
else document.documentElement.classList.add('no-gl');
if (stage) {
  const { ndc, reduce } = stage;
  const LIME = new THREE.Color(0xc8f31d);

  // textura de pó em círculo, usada no magnésio e na poeira do ar
  const dotTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();

  // ================= 1) KETTLEBELL =================
  {
    const el = $('#bell3d');
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x1a1c1f, 0.5));
    const key = new THREE.DirectionalLight(0xffffff, 2.6);
    key.position.set(-3, 6, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 20 });
    key.shadow.radius = 6;
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xc8f31d, 3.2);
    rim.position.set(4, 2.5, -4);
    scene.add(rim);
    const rim2 = new THREE.DirectionalLight(0xff8a5c, 1.1);
    rim2.position.set(-5, 0.5, -3);
    scene.add(rim2);

    // ferro fundido: textura com granulado e o peso escrito em verde
    const W = 2048, H = 512;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const bump = document.createElement('canvas'); bump.width = 512; bump.height = 128;
    {
      const b = bump.getContext('2d');
      const img = b.createImageData(512, 128);
      for (let i = 0; i < img.data.length; i += 4) { const v = 110 + Math.random() * 60; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
      b.putImageData(img, 0, 0);
    }
    const mapTex = new THREE.CanvasTexture(cv);
    mapTex.colorSpace = THREE.SRGBColorSpace;
    mapTex.anisotropy = 8;
    const bumpTex = new THREE.CanvasTexture(bump);
    bumpTex.wrapS = bumpTex.wrapT = THREE.RepeatWrapping;
    function paintLabel() {
      const x = cv.getContext('2d');
      x.fillStyle = '#2B2D31'; x.fillRect(0, 0, W, H);
      // manchas suaves do ferro
      for (let i = 0; i < 220; i++) {
        x.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * 0.035})`;
        x.beginPath(); x.arc(Math.random() * W, Math.random() * H, 10 + Math.random() * 60, 0, 7); x.fill();
      }
      // u = 0,5 fica na frente (o corpo é girado meia volta). O texto é achatado na vertical para
      // compensar a diferença entre a volta do corpo e a altura do perfil
      x.save();
      x.translate(W * 0.5, H * 0.52);
      x.scale(1, 0.78);
      x.fillStyle = '#C8F31D';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = '800 230px Unbounded, "Arial Black", sans-serif';
      x.fillText('16', 0, -40);
      x.font = '700 64px "Space Grotesk", Arial, sans-serif';
      x.fillText('K G', 0, 120);
      x.restore();
      x.save();
      x.translate(W * 0.0 + 1, H * 0.5);
      x.fillStyle = 'rgba(200,243,29,.55)';
      x.font = '700 46px Unbounded, Arial, sans-serif';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('PULSO', 0, 0); x.fillText('PULSO', W - 2, 0); // a palavra atravessa a emenda de trás
      x.restore();
      mapTex.needsUpdate = true;
    }
    paintLabel();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(paintLabel);

    const iron = new THREE.MeshStandardMaterial({ map: mapTex, metalness: 0.55, roughness: 0.52, bumpMap: bumpTex, bumpScale: 0.6, envMapIntensity: 0.9 });
    const ironH = new THREE.MeshStandardMaterial({ color: 0x2b2d31, metalness: 0.6, roughness: 0.4, bumpMap: bumpTex, bumpScale: 0.25, envMapIntensity: 1 });

    // corpo: esfera com base achatada, feita no torno
    const prof = [new THREE.Vector2(0, 0), new THREE.Vector2(0.56, 0)];
    const th0 = -Math.acos(0.56), th1 = Math.acos(0.42);
    for (let i = 0; i <= 40; i++) {
      const th = th0 + (th1 - th0) * (i / 40);
      prof.push(new THREE.Vector2(Math.cos(th), 1 + Math.sin(th)));
    }
    prof.push(new THREE.Vector2(0.2, 1.93), new THREE.Vector2(0, 1.94));
    const bodyGeo = new THREE.LatheGeometry(prof, 96);
    const bell = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, iron);
    body.rotation.y = Math.PI;
    body.castShadow = true;
    bell.add(body);
    // alça: um arco que sai do topo, com a base mais grossa
    const hp = [[-0.4, 1.78], [-0.5, 2.1], [-0.56, 2.45], [-0.5, 2.72], [-0.3, 2.88], [0, 2.92], [0.3, 2.88], [0.5, 2.72], [0.56, 2.45], [0.5, 2.1], [0.4, 1.78]];
    const handle = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hp.map(([a, b]) => new THREE.Vector3(a, b, 0))), 120, 0.13, 24, false), ironH);
    handle.castShadow = true;
    bell.add(handle);
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 16), ironH);
      horn.position.set(0.42 * s, 1.82, 0);
      horn.scale.set(1, 1.2, 0.9);
      bell.add(horn);
    }
    // o kettlebell pende da alça, como se alguém o segurasse
    const pivot = new THREE.Group();
    pivot.position.set(0, 1.35, 0);
    bell.position.y = -2.85;
    pivot.add(bell);
    scene.add(pivot);
    // chão que só recebe a sombra, e um anel verde no lugar dela
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({ opacity: 0.45 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.85;
    floor.receiveShadow = true;
    scene.add(floor);
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.19, 96), new THREE.MeshBasicMaterial({ color: LIME, transparent: true, opacity: 0.35 }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -1.84;
    scene.add(ring);

    // poeira no ar e magnésio que cai ao tocar
    const N = 70, MAXC = 160;
    const dust = new THREE.BufferGeometry();
    const dp = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { dp[i * 3] = (Math.random() - 0.5) * 6; dp[i * 3 + 1] = -1.8 + Math.random() * 4.4; dp[i * 3 + 2] = (Math.random() - 0.5) * 4; }
    dust.setAttribute('position', new THREE.BufferAttribute(dp, 3));
    scene.add(new THREE.Points(dust, new THREE.PointsMaterial({ map: dotTex, size: 0.06, transparent: true, opacity: 0.45, depthWrite: false, color: 0xe8ffc0 })));
    const chalk = new THREE.BufferGeometry();
    const cp = new Float32Array(MAXC * 3), cvel = new Float32Array(MAXC * 3), clife = new Float32Array(MAXC);
    chalk.setAttribute('position', new THREE.BufferAttribute(cp, 3));
    const chalkMat = new THREE.PointsMaterial({ map: dotTex, size: 0.16, transparent: true, opacity: 0.8, depthWrite: false, color: 0xffffff });
    const chalkPts = new THREE.Points(chalk, chalkMat);
    chalkPts.frustumCulled = false;
    scene.add(chalkPts);
    let cHead = 0;
    const tmp = new THREE.Vector3();
    function puff() {
      bell.updateMatrixWorld();
      for (let i = 0; i < 40; i++) {
        const k = cHead++ % MAXC;
        // nasce na superfície da esfera do corpo
        const a = Math.random() * Math.PI * 2, y = Math.random() * 1.6 + 0.2;
        tmp.set(Math.cos(a) * 0.95, y, Math.sin(a) * 0.95);
        bell.localToWorld(tmp);
        cp[k * 3] = tmp.x; cp[k * 3 + 1] = tmp.y; cp[k * 3 + 2] = tmp.z;
        cvel[k * 3] = Math.cos(a) * (0.6 + Math.random()); cvel[k * 3 + 1] = Math.random() * 1.2; cvel[k * 3 + 2] = Math.sin(a) * (0.6 + Math.random());
        clife[k] = 1;
      }
    }

    const swing = { a: 0, v: 0, b: 0, bv: 0 };
    const spin = dragSpin(el, {
      axisX: false,
      onTap() { puff(); if (!reduce) { swing.v += 1.6 * (Math.random() < 0.5 ? -1 : 1); swing.bv += 1.2; } }
    });
    let lastY = scrollY;
    stage.addView(el, {
      scene, camera,
      frame(dt, t, r) {
        const portrait = r.width / r.height < 0.95;
        camera.position.set(0, 1.1, portrait ? 13 : 12);
        camera.lookAt(0, -0.05, 0);
        spin.step(reduce ? 0 : 0.0035);
        // pêndulo: a rolagem empurra para os lados e para a frente
        const dy = scrollY - lastY; lastY = scrollY;
        if (!reduce) {
          swing.v += (-swing.a * 14 - swing.v * 2.4) * dt + Math.max(-0.6, Math.min(0.6, dy * 0.004));
          swing.bv += (-swing.b * 14 - swing.bv * 2.4) * dt + Math.max(-0.5, Math.min(0.5, dy * 0.003));
        }
        swing.a += swing.v * dt; swing.b += swing.bv * dt;
        swing.a = Math.max(-0.9, Math.min(0.9, swing.a)); swing.b = Math.max(-0.8, Math.min(0.8, swing.b));
        const idle = reduce ? 0 : Math.sin(t * 0.9) * 0.035;
        pivot.rotation.set(swing.b + idle * 0.5, spin.yaw, swing.a + idle);
        ring.material.opacity = 0.25 + 0.15 * Math.sin(t * 2.2);
        // poeira sobe devagar
        if (!reduce) {
          for (let i = 0; i < N; i++) { dp[i * 3 + 1] += dt * 0.08; dp[i * 3] += Math.sin(t * 0.5 + i) * dt * 0.03; if (dp[i * 3 + 1] > 2.6) dp[i * 3 + 1] = -1.8; }
          dust.attributes.position.needsUpdate = true;
        }
        let any = false;
        for (let k = 0; k < MAXC; k++) {
          if (clife[k] <= 0) { cp[k * 3 + 1] = -99; continue; }
          any = true;
          clife[k] -= dt * 0.7;
          cvel[k * 3 + 1] -= dt * 1.4;
          cvel[k * 3] *= 0.97; cvel[k * 3 + 2] *= 0.97;
          cp[k * 3] += cvel[k * 3] * dt; cp[k * 3 + 1] = Math.max(-1.83, cp[k * 3 + 1] + cvel[k * 3 + 1] * dt); cp[k * 3 + 2] += cvel[k * 3 + 2] * dt;
        }
        chalkMat.opacity = 0.8;
        chalkPts.visible = any;
        if (any) chalk.attributes.position.needsUpdate = true;
      }
    });
  }

  // ================= 2) BONECO COM OS MÚSCULOS DO DIA =================
  {
    const el = $('#body3d');
    const tag = $('#mtag');
    const NAMES = { peito: 'Peito', costas: 'Costas', ombros: 'Ombros', biceps: 'Bíceps', triceps: 'Tríceps', abdomen: 'Abdômen', gluteos: 'Glúteos', quadriceps: 'Quadríceps', posteriores: 'Posteriores', panturrilhas: 'Panturrilhas' };
    const BACK = new Set(['costas', 'gluteos', 'posteriores', 'panturrilhas', 'triceps']);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 100);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x22252a, 0.45));
    const key = new THREE.DirectionalLight(0xffffff, 1.7);
    key.position.set(-3, 5, 6);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xc8f31d, 2.4);
    rim.position.set(4, 3, -5);
    scene.add(rim);
    const rim2 = new THREE.DirectionalLight(0xffffff, 1.2);
    rim2.position.set(-4, 2, -5);
    scene.add(rim2);

    const clay = new THREE.MeshPhysicalMaterial({ color: 0x5f656c, roughness: 0.55, metalness: 0.1, envMapIntensity: 0.3 });
    const model = new THREE.Group();
    scene.add(model);
    const parts = [];
    const add = (geo, pos, scale, rot) => {
      const m = new THREE.Mesh(geo, clay);
      m.position.copy(pos);
      if (scale) m.scale.copy(scale);
      if (rot) m.quaternion.copy(rot);
      model.add(m); parts.push(m);
      return m;
    };
    const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
    const sph = new THREE.SphereGeometry(1, 48, 32);
    const UP = new THREE.Vector3(0, 1, 0);
    function limb(a, b, r) {
      const dir = b.clone().sub(a), len = dir.length();
      const q = new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize());
      return add(new THREE.CapsuleGeometry(r, len, 10, 24), a.clone().add(b).multiplyScalar(0.5), null, q);
    }
    // cabeça, pescoço e tronco
    add(sph, V(0, 3.36), V(0.2, 0.25, 0.22));
    limb(V(0, 3.0), V(0, 3.18), 0.09);
    add(sph, V(0, 2.55), V(0.46, 0.53, 0.27));
    add(sph, V(0, 2.02), V(0.34, 0.42, 0.22));
    add(sph, V(0, 1.62), V(0.37, 0.26, 0.24));
    // braços (levemente abertos)
    for (const s of [-1, 1]) {
      add(sph, V(0.5 * s, 2.8), V(0.13, 0.13, 0.13));
      limb(V(0.53 * s, 2.76), V(0.64 * s, 2.16), 0.1);
      limb(V(0.64 * s, 2.16), V(0.72 * s, 1.6), 0.085);
      add(sph, V(0.74 * s, 1.44), V(0.07, 0.12, 0.05));
      // pernas
      limb(V(0.18 * s, 1.55), V(0.2 * s, 0.86), 0.15);
      limb(V(0.2 * s, 0.86), V(0.21 * s, 0.2), 0.11);
      add(sph, V(0.21 * s, 0.07, 0.07), V(0.1, 0.07, 0.19));
    }
    model.updateMatrixWorld(true);

    // músculos: almofadas que nascem na superfície do corpo, achadas com um raio vindo de frente ou de trás
    const ray = new THREE.Raycaster();
    const muscles = [];
    const mBase = new THREE.Color(0x3f444a);
    function pad(id, x, y, side, s, rz = 0) {
      const z = side === 'f' ? 5 : -5;
      ray.set(V(x, y, z), V(0, 0, -Math.sign(z)));
      const h = ray.intersectObjects(parts, false)[0];
      if (!h) return;
      const n = h.face.normal.clone().transformDirection(h.object.matrixWorld);
      const mat = new THREE.MeshPhysicalMaterial({ color: mBase.clone(), roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.35, emissive: LIME.clone(), emissiveIntensity: 0, envMapIntensity: 0.35 });
      const m = new THREE.Mesh(sph, mat);
      m.position.copy(h.point).addScaledVector(n, -s[2] * 0.35);
      // o eixo z da almofada aponta para fora do corpo; depois gira no próprio plano
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
      m.rotateZ(rz * (side === 'f' ? 1 : -1));
      m.scale.set(s[0], s[1], s[2]);
      m.userData = { id, glow: 0 };
      model.add(m);
      muscles.push(m);
    }
    const armA = Math.atan2(0.11, 0.6);
    for (const s of [-1, 1]) {
      pad('peito', 0.19 * s, 2.68, 'f', [0.19, 0.13, 0.09], -0.15 * s);
      pad('biceps', 0.585 * s, 2.46, 'f', [0.085, 0.19, 0.07], armA * s);
      pad('triceps', 0.585 * s, 2.46, 'b', [0.085, 0.2, 0.07], -armA * s);
      for (const y of [2.24, 2.07, 1.9]) pad('abdomen', 0.072 * s, y, 'f', [0.064, 0.074, 0.045]);
      pad('costas', 0.2 * s, 2.42, 'b', [0.19, 0.3, 0.08], 0.28 * s);
      pad('gluteos', 0.15 * s, 1.58, 'b', [0.16, 0.16, 0.1]);
      pad('quadriceps', 0.19 * s, 1.2, 'f', [0.13, 0.3, 0.08]);
      pad('posteriores', 0.19 * s, 1.2, 'b', [0.12, 0.28, 0.07]);
      pad('panturrilhas', 0.205 * s, 0.6, 'b', [0.09, 0.2, 0.07]);
      // ombro: uma calota em volta da articulação
      const mat = new THREE.MeshPhysicalMaterial({ color: mBase.clone(), roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.35, emissive: LIME.clone(), emissiveIntensity: 0, envMapIntensity: 0.35 });
      const d = new THREE.Mesh(sph, mat);
      d.position.set(0.52 * s, 2.8, 0);
      d.scale.set(0.155, 0.17, 0.15);
      d.userData = { id: 'ombros', glow: 0 };
      model.add(d); muscles.push(d);
    }
    pad('costas', 0, 2.86, 'b', [0.26, 0.13, 0.07]);

    // base: disco escuro com anel verde
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.95, 0.08, 64), new THREE.MeshStandardMaterial({ color: 0x17191c, roughness: 0.5, metalness: 0.4 }));
    base.position.y = -0.04;
    scene.add(base);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.93, 0.012, 8, 96), new THREE.MeshBasicMaterial({ color: LIME }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.002;
    scene.add(ring);

    let active = new Set(window.__muscles || []), kind = window.__dayKind || 'forca';
    let face = 0, turning = false, hover = null, beatT = 0;
    function onDay(mus, k) {
      active = new Set(mus); kind = k;
      const back = mus.filter((m) => BACK.has(m)).length, front = mus.length - back;
      // só costas: vira de costas; frente e costas juntos: dá a volta devagar para mostrar os dois
      turning = back > 0 && front > 0 && mus.length < 10 && !reduce;
      face = back > front ? Math.PI : 0;
      muscles.forEach((m) => { if (active.has(m.userData.id)) m.userData.glow = 1.6; }); // um clarão ao trocar de dia
    }
    addEventListener('muscles', (e) => onDay(e.detail.mus, e.detail.kind));
    onDay([...active], kind);

    const spin = dragSpin(el, { axisX: false });
    function hit(e) {
      if (!view.rect) return null;
      ray.setFromCamera(ndc(e, view), camera);
      // o corpo entra no teste para que músculos escondidos atrás dele não respondam
      const h = ray.intersectObjects([...muscles, ...parts], false)[0];
      return h && h.object.userData.id ? h.object : null;
    }
    el.addEventListener('pointermove', (e) => {
      if (spin.dragging && spin.moved > 6) { tag.classList.remove('on'); return; }
      hover = hit(e);
      if (hover) {
        const r = el.getBoundingClientRect();
        tag.textContent = NAMES[hover.userData.id] + (active.has(hover.userData.id) ? ' · hoje' : '');
        tag.style.transform = `translate(${e.clientX - r.left + 14}px, ${e.clientY - r.top - 34}px)`;
        tag.classList.add('on');
      } else tag.classList.remove('on');
    });
    el.addEventListener('pointerleave', () => { hover = null; tag.classList.remove('on'); });

    let yaw = 0;
    const off = new THREE.Color(), on = new THREE.Color(0xc8f31d);
    const view = stage.addView(el, {
      scene, camera,
      frame(dt, t, r) {
        const portrait = r.width / r.height < 0.8;
        camera.position.set(0, 2.1, portrait ? 13 : 11);
        camera.lookAt(0, 1.72, 0);
        spin.step(0);
        spin.yaw *= spin.dragging ? 1 : 0.985;
        if (turning && !spin.dragging) face += dt * 0.7;
        const sway = reduce || turning ? 0 : Math.sin(t * 0.45) * 0.35;
        let target = face + sway + spin.yaw;
        // gira pelo caminho mais curto
        let d = target - yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
        yaw += d * Math.min(1, dt * 3);
        model.rotation.y = yaw;
        // batimento: no cardio e no HIIT o corpo todo pulsa de leve
        const rate = kind === 'hiit' ? 2.6 : kind === 'cardio' ? 1.9 : 1.2;
        beatT += dt * rate;
        const ph = beatT % 1;
        const beat = Math.exp(-Math.pow((ph - 0.1) / 0.05, 2)) + 0.6 * Math.exp(-Math.pow((ph - 0.3) / 0.05, 2));
        const whole = (kind === 'hiit' || kind === 'cardio') && !reduce ? beat * 0.35 : 0;
        muscles.forEach((m) => {
          const ud = m.userData, isOn = active.has(ud.id);
          ud.glow += ((isOn ? 1 : 0) - ud.glow) * Math.min(1, dt * 4);
          const g = Math.max(0, ud.glow);
          off.copy(mBase).lerp(on, Math.min(1, g));
          m.material.color.copy(off);
          m.material.emissiveIntensity = isOn ? 0.55 + (reduce ? 0 : 0.35 * beat) + Math.max(0, ud.glow - 1) * 1.5 : whole + (hover === m ? 0.25 : 0);
        });
        ring.material.color.setRGB(0.78 + beat * 0.2, 0.95, 0.11 + beat * 0.3);
      }
    });
  }
}
