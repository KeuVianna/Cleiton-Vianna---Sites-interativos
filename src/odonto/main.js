// Lume Odontologia (projeto fictício): dentes em 3D procedurais e as interações da página.
import * as THREE from 'three';
import { createStage, dragSpin } from '../shared/stage.js';
import { cursor, magnetic, liveTitle, tilt, photos, dragScroll } from '../shared/fx.js';

const $ = (s) => document.querySelector(s);
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
cursor('#138A87');
magnetic('.btn', 0.22);
liveTitle($('#t1'));
tilt('.tr, .shot', 6);
photos();
dragScroll($('#gallery'));

// manchas de cor do fundo seguem o mouse de leve
{
  const blobs = [...document.querySelectorAll('.blob')];
  if (!REDUCE) addEventListener('pointermove', (e) => {
    const x = e.clientX / innerWidth - 0.5, y = e.clientY / innerHeight - 0.5;
    blobs.forEach((b, i) => { b.style.translate = `${x * (40 + i * 30)}px ${y * (30 + i * 20)}px`; });
  }, { passive: true });
}

// perguntas frequentes abrem e fecham com animação de altura
document.querySelectorAll('.faq details').forEach((d) => {
  const sum = d.querySelector('summary'), body = d.querySelector('p');
  sum.addEventListener('click', (e) => {
    if (REDUCE) return;
    e.preventDefault();
    if (d.open) {
      const a = body.animate([{ height: body.offsetHeight + 'px', opacity: 1 }, { height: '0px', opacity: 0 }], { duration: 320, easing: 'cubic-bezier(.3,.7,.2,1)' });
      d.classList.remove('opening');
      a.onfinish = () => { d.open = false; };
    } else {
      d.open = true;
      body.animate([{ height: '0px', opacity: 0 }, { height: body.offsetHeight + 'px', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.3,.7,.2,1)' });
    }
  });
});

// confete ao confirmar o agendamento
addEventListener('booked', (e) => {
  if (REDUCE) return;
  const from = e.detail && e.detail.from;
  const r = from ? from.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 };
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const COLORS = ['#D3F1E8', '#138A87', '#FF7A5C', '#FFFFFF', '#7FD8C3'];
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

// ======================= 3D =======================
const stage = createStage({ exposure: 1.0, tone: THREE.NeutralToneMapping });
if (stage) document.documentElement.classList.add('gl');
if (stage) {
  const { ndc, reduce } = stage;
  const ray = new THREE.Raycaster();

  // ---------- formas dos dentes ----------
  // cada coroa nasce de uma esfera deformada: caixa arredondada (superelipsoide),
  // afinada no colo, com borda incisal fina nos incisivos, ponta no canino e cúspides nos pré-molares e molares
  const DIM = { // largura (ao longo do arco), altura, espessura
    inc1: [0.86, 1.05, 0.66], inc2: [0.66, 0.92, 0.6], can: [0.76, 1.08, 0.8],
    pre: [0.7, 0.82, 0.86], mol: [1.02, 0.74, 1.0], mol2: [0.94, 0.72, 0.96], siso: [0.86, 0.66, 0.9],
    linc: [0.54, 0.86, 0.58]
  };
  const sgn = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
  const gauss = (dx, dz, r) => Math.exp(-(dx * dx + dz * dz) / (r * r));
  const geoCache = {};
  function toothGeo(kind) {
    if (geoCache[kind]) return geoCache[kind];
    const [W, H, D] = DIM[kind];
    const g = new THREE.SphereGeometry(1, 48, 40);
    const p = g.attributes.position;
    const col = new Float32Array(p.count * 3);
    const front = kind.includes('inc') || kind === 'can';
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      // caixa arredondada
      x = sgn(x, 0.62); z = sgn(z, 0.62); y = sgn(y, 0.85);
      const t = (y + 1) / 2; // 0 = raiz/colo, 1 = borda
      let w = W / 2, d = D / 2, h = y * H / 2;
      // colo mais estreito
      const neck = 1 - 0.22 * Math.pow(1 - t, 2.2);
      w *= neck; d *= neck;
      if (front) {
        // borda incisal fina e levemente inclinada para dentro
        d *= 1 - 0.62 * Math.pow(t, 1.6);
        z -= 0.08 * t * t;
        if (kind === 'can') { w *= 1 - 0.42 * Math.pow(t, 2.4); h += 0.12 * Math.pow(t, 3) * (1 - Math.min(1, Math.abs(x) * 1.4)); }
        // face da frente um pouco convexa
        if (z > 0) z *= 1 + 0.06 * (1 - x * x);
      }
      let X = x * w, Z = z * d, Y = h;
      if (!front && y > 0.35) {
        // cúspides em cima, sulco no meio
        const k = (y - 0.35) / 0.65;
        let bump = 0;
        if (kind === 'pre') bump = 0.16 * (gauss(X, Z - D * 0.2, 0.22) + gauss(X, Z + D * 0.22, 0.2)) - 0.08 * gauss(0, Z, 0.08);
        else bump = 0.13 * (gauss(X - W * 0.23, Z - D * 0.22, 0.2) + gauss(X + W * 0.23, Z - D * 0.22, 0.2) + gauss(X - W * 0.23, Z + D * 0.24, 0.2) + gauss(X + W * 0.22, Z + D * 0.22, 0.2)) - 0.07 * (gauss(X, 0, 0.07) + gauss(0, Z, 0.07));
        Y += bump * k * 1.4;
      }
      p.setXYZ(i, X, Y + H / 2, Z);
      // cor: colo mais amarelado, meio claro, borda incisal com um toque azulado e translúcido
      const r = front ? 1 - 0.07 * Math.pow(t, 6) : 1, gch = front ? 1 - 0.04 * Math.pow(t, 6) : 1;
      const warm = Math.pow(1 - t, 3);
      col[i * 3] = r * (1 - 0.02 * warm);
      col[i * 3 + 1] = gch * (1 - 0.08 * warm);
      col[i * 3 + 2] = (front ? 1 + 0.02 * Math.pow(t, 6) : 1) * (1 - 0.2 * warm);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return (geoCache[kind] = g);
  }
  const KIND_UP = { 1: 'inc1', 2: 'inc2', 3: 'can', 4: 'pre', 5: 'pre', 6: 'mol', 7: 'mol2', 8: 'siso' };
  const KIND_LO = { 1: 'linc', 2: 'linc', 3: 'can', 4: 'pre', 5: 'pre', 6: 'mol', 7: 'mol2', 8: 'siso' };
  const UPPER = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
  const LOWER = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];

  const archCurve = (k = 1) => new THREE.CatmullRomCurve3([
    [-2.55, -2.2], [-2.42, -1.1], [-2.15, 0.05], [-1.7, 1.0], [-0.95, 1.62], [0, 1.85], [0.95, 1.62], [1.7, 1.0], [2.15, 0.05], [2.42, -1.1], [2.55, -2.2]
  ].map(([x, z]) => new THREE.Vector3(x * k, 0, z * k)), false, 'centripetal');

  // monta uma arcada: devolve o grupo, os dentes e a gengiva
  function buildArch({ lower = false, mat, gumMat, perTooth = false, scale = 1 }) {
    const group = new THREE.Group();
    const list = lower ? LOWER : UPPER;
    const kinds = lower ? KIND_LO : KIND_UP;
    const curve = archCurve(lower ? 0.9 * scale : scale);
    const L = curve.getLength();
    const widths = list.map((n) => DIM[kinds[n % 10]][0]);
    const total = widths.reduce((a, b) => a + b, 0);
    const k = (L * 0.97) / total;
    let acc = (L - total * k) / 2;
    const teeth = [];
    list.forEach((n, i) => {
      const w = widths[i] * k;
      const u = (acc + w / 2) / L;
      acc += w;
      const pos = curve.getPointAt(u), tan = curve.getTangentAt(u);
      const m = new THREE.Mesh(toothGeo(kinds[n % 10]), perTooth ? mat.clone() : mat);
      m.scale.setScalar(k);
      const holder = new THREE.Group();
      holder.position.copy(pos);
      holder.rotation.y = Math.atan2(-tan.z, tan.x);
      // dentes de trás um pouco mais baixos
      const back = Math.abs(u - 0.5) * 2;
      m.position.y = -0.1 * back;
      holder.add(m);
      if (lower) holder.rotation.x = 0; else holder.rotation.z = Math.PI; // de cabeça para baixo na arcada de cima
      m.castShadow = true;
      m.userData = { n, holder, u, base: holder.position.clone() };
      group.add(holder);
      teeth.push(m);
    });
    // gengiva: um tubo ao longo do arco, achatado
    const pts = curve.getSpacedPoints(80).map((p) => p.clone().multiplyScalar(1));
    const gum = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.36, 24, false), gumMat);
    gum.scale.y = 0.85;
    gum.position.y = lower ? -0.12 : 0.12;
    if (!lower) gum.position.y = 0.12;
    // tampas nas pontas
    [pts[0], pts[pts.length - 1]].forEach((p) => {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.36, 24, 16), gumMat);
      cap.position.copy(p); cap.position.y = gum.position.y; cap.scale.y = 0.85;
      group.add(cap);
    });
    group.add(gum);
    return { group, teeth, gum };
  }

  const enamel = (color = 0xfaf4ea) => new THREE.MeshPhysicalMaterial({
    color, vertexColors: true, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08,
    sheen: 0.4, sheenColor: new THREE.Color(0xdff4ff), sheenRoughness: 0.4, envMapIntensity: 1.1
  });
  const gumMaterial = () => new THREE.MeshPhysicalMaterial({ color: 0xe58f96, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.3, sheen: 0.6, sheenColor: new THREE.Color(0xffc4c4) });
  function softLights(scene, k = 1) {
    scene.add(new THREE.HemisphereLight(0xffffff, 0xbfe3dc, 0.9 * k));
    const key = new THREE.DirectionalLight(0xffffff, 2.2 * k);
    key.position.set(-2, 5, 6);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xbff3e6, 1.4 * k);
    rim.position.set(4, 2, -5);
    scene.add(rim);
  }

  // ================= 1) SIMULADOR DE CLAREAMENTO =================
  {
    const el = $('#smile3d');
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 100);
    softLights(scene);
    const mat = enamel();
    const gm = gumMaterial();
    const model = new THREE.Group();
    const up = buildArch({ mat, gumMat: gm });
    const lo = buildArch({ lower: true, mat, gumMat: gm });
    up.group.position.y = 0.78;
    lo.group.position.set(0, -0.86, -0.1);
    model.add(up.group, lo.group);
    scene.add(model);

    // brilhos (aparecem nos tons mais claros)
    const sparkTex = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const x = c.getContext('2d');
      const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, 64, 64);
      x.fillStyle = '#fff'; x.fillRect(31, 2, 2, 60); x.fillRect(2, 31, 60, 2);
      return new THREE.CanvasTexture(c);
    })();
    const sparks = [11, 21, 13, 23, 12].map((n, i) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
      const t = up.teeth.find((m) => m.userData.n === n);
      s.userData = { t, ph: i * 1.3 };
      scene.add(s);
      return s;
    });

    const spin = dragSpin(el);
    el.dataset.cursor = 'girar';
    const tmp = new THREE.Vector3();
    const cA = new THREE.Color(), cB = new THREE.Color();
    let gleam = 0;
    stage.addView(el, {
      scene, camera,
      frame(dt, t, r) {
        const portrait = r.width / r.height < 1.2;
        camera.position.set(0, 0.6, portrait ? 12.5 : 10.5);
        camera.lookAt(0, -0.05, 0.6);
        spin.step(0);
        const idle = reduce || spin.dragging ? 0 : Math.sin(t * 0.5) * 0.12;
        spin.yaw *= spin.dragging ? 1 : 0.97;
        model.rotation.y = spin.yaw + idle;
        model.rotation.x = 0.12 + spin.pitch * 0.6;
        // cor vinda do controle
        const c = window.__shade;
        if (c) { cA.setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace); mat.color.lerp(cA, 0.25); }
        const v = window.__shadeV || 0;
        gleam += ((v > 6.2 ? 1 : 0) - gleam) * 0.08;
        mat.clearcoatRoughness = 0.18 - gleam * 0.12;
        model.updateMatrixWorld();
        sparks.forEach((s) => {
          const { t: tooth, ph } = s.userData;
          tooth.getWorldPosition(tmp);
          s.position.copy(tmp).add(new THREE.Vector3(0.12, -0.25, 0.45));
          const tw = 0.5 + 0.5 * Math.sin(t * 3 + ph);
          s.material.opacity = gleam * tw;
          s.scale.setScalar(0.25 + 0.35 * tw * gleam);
          s.material.rotation = t * 0.6 + ph;
        });
      }
    });
  }

  // ================= 2) MAPA DO SORRISO =================
  {
    const el = $('#arch3d');
    const tag = $('#toothTag');
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    softLights(scene, 1.05);
    const gm = gumMaterial();
    const base = enamel(0xf7f1e6);
    // as duas arcadas abertas, vistas de cima, como numa ficha dentária
    const up = buildArch({ mat: base, gumMat: gm, perTooth: true });
    const lo = buildArch({ lower: true, mat: base, gumMat: gm, perTooth: true });
    // coroas viradas para a câmera; a frente da arcada de cima fica no alto da tela e a de baixo embaixo,
    // com a direita do paciente à esquerda de quem olha
    up.group.rotation.x = -Math.PI / 2;
    const upWrap = new THREE.Group(); upWrap.add(up.group);
    upWrap.position.set(0, 3.1, 0);
    const loWrap = new THREE.Group(); loWrap.add(lo.group);
    lo.group.rotation.set(Math.PI / 2, 0, 0);
    loWrap.position.set(0, -3.1, 0);
    const board = new THREE.Group();
    board.add(upWrap, loWrap);
    scene.add(board);
    const all = [...up.teeth, ...lo.teeth];
    const byN = new Map(all.map((m) => [m.userData.n, m]));
    const TEAL = new THREE.Color(0x138a87), MINT = new THREE.Color(0x7fd8c3);
    let hover = null, selected = 11, lift = new Map();

    function select(n, fromPage) {
      selected = n;
      if (!fromPage && window.pickTooth) window.pickTooth(n);
    }
    addEventListener('tooth', (e) => { selected = e.detail; });
    const spin = dragSpin(el, {
      onTap(e) {
        const h = hit(e);
        if (h) select(h.userData.n);
      }
    });
    function hit(e) {
      if (!view.rect) return null;
      ray.setFromCamera(ndc(e, view), camera);
      const h = ray.intersectObjects(all, false)[0];
      return h ? h.object : null;
    }
    el.addEventListener('pointermove', (e) => {
      if (spin.dragging && spin.moved > 6) return;
      hover = hit(e);
      el.dataset.cursor = hover ? 'dente ' + hover.userData.n : 'girar';
      if (hover) {
        const r = el.getBoundingClientRect();
        tag.textContent = hover.userData.n;
        tag.style.transform = `translate(${e.clientX - r.left + 14}px, ${e.clientY - r.top - 34}px)`;
        tag.classList.add('on');
      } else tag.classList.remove('on');
    });
    el.addEventListener('pointerleave', () => { hover = null; tag.classList.remove('on'); });
    // teclado: setas percorrem os dentes
    const ORDER = [...UPPER, ...LOWER.slice().reverse()];
    el.addEventListener('keydown', (e) => {
      const i = ORDER.indexOf(selected);
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); select(ORDER[(i + 1) % ORDER.length]); }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); select(ORDER[(i - 1 + ORDER.length) % ORDER.length]); }
    });

    const view = stage.addView(el, {
      scene, camera, pad: [0.04, 0.04, 0.04, 0.04],
      frame(dt, t, r) {
        const portrait = r.width / r.height < 0.85;
        camera.position.set(0, -2.5, portrait ? 25 : 22);
        camera.lookAt(0, -0.1, 0);
        spin.step(0);
        spin.yaw *= spin.dragging ? 1 : 0.96;
        board.rotation.y = spin.yaw * 0.8;
        board.rotation.x = -0.12 + spin.pitch * 0.5 + (reduce ? 0 : Math.sin(t * 0.4) * 0.03);
        all.forEach((m) => {
          const n = m.userData.n;
          const want = n === selected ? 1 : hover === m ? 0.35 : 0;
          const cur = (lift.get(n) || 0) + (want - (lift.get(n) || 0)) * Math.min(1, dt * 9);
          lift.set(n, cur);
          m.position.z = 0;
          m.position.y = -0.1 * Math.abs(m.userData.u - 0.5) * 2 + cur * 0.55;
          m.rotation.y = n === selected && !reduce ? t * 1.2 : m.rotation.y * 0.9;
          m.material.emissive.copy(n === selected ? TEAL : MINT);
          m.material.emissiveIntensity = n === selected ? 0.55 : hover === m ? 0.25 : 0;
          if (n === selected) m.material.color.setRGB(0.55, 0.9, 0.84); else m.material.color.set(0xf7f1e6);
        });
      }
    });
  }

  // ================= 3) ALINHADORES =================
  {
    const el = $('#row3d');
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
    softLights(scene, 0.95);
    const mat = enamel(0xf8f2e8);
    const gm = gumMaterial();
    const up = buildArch({ mat, gumMat: gm });
    scene.add(up.group);
    up.group.rotation.z = 0;
    // placa transparente: uma casca um pouco maior que cada dente
    const tray = new THREE.MeshPhysicalMaterial({ color: 0xe6fff8, roughness: 0.05, transparent: true, opacity: 0, clearcoat: 1, envMapIntensity: 2.2, depthWrite: false });
    const shells = up.teeth.map((m) => {
      const s = new THREE.Mesh(m.geometry, tray);
      s.scale.setScalar(1.08);
      s.position.y = -0.02;
      m.add(s);
      return s;
    });
    // desalinhamento inicial (só nos dentes da frente)
    const MIS = { 13: [0.05, 0.22, 0.35], 12: [-0.06, -0.16, -0.4], 11: [0.04, 0.18, 0.25], 21: [-0.05, -0.12, -0.3], 22: [0.08, 0.24, 0.5], 23: [-0.04, -0.14, -0.28], 14: [0, 0.1, 0.2], 24: [0, -0.1, -0.22] };
    up.teeth.forEach((m) => { m.userData.mis = MIS[m.userData.n] || [0, 0, 0]; });
    const spin = dragSpin(el, { axisX: false });
    el.dataset.cursor = 'girar';
    stage.addView(el, {
      scene, camera,
      frame(dt, t, r) {
        const p = window.__alignP || 0;
        const e = p * p * (3 - 2 * p);
        const portrait = r.width / r.height < 1.1;
        const az = -0.55 + e * 0.55 + spin.yaw;
        const dist = portrait ? 9.5 : 8;
        camera.position.set(Math.sin(az) * dist, -1.9 + e * 0.7, Math.cos(az) * dist);
        camera.lookAt(0, -0.45, 0.2);
        spin.step(0);
        spin.yaw *= spin.dragging ? 1 : 0.95;
        up.teeth.forEach((m) => {
          const [dx, dz, rot] = m.userData.mis;
          const k = 1 - e;
          m.position.x = dx * k;
          m.position.z = dz * k;
          m.rotation.y = rot * k;
        });
        tray.opacity = p > 0.15 && p < 0.97 ? Math.min(0.32, (p - 0.15) * 2, (0.97 - p) * 4) : 0;
        shells.forEach((s) => { s.visible = tray.opacity > 0.01; });
      }
    });
  }
}
