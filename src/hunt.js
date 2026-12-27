// Caça aos cristais: cinco cristais escondidos (o progresso fica salvo no aparelho), os trampolins de vento e os fogos.
import * as THREE from 'three';
import { DEF, PLACES } from './world.js';

const KEY = 'ilha-cristais';

export function createHunt({ world, parent, pads, store, onFound, reduceMotion, lowEnd }) {
  const kind = (x, y, z) => DEF[world.get(x, y, z)].kind;
  const up = (x, y, z) => { while (kind(x, y, z) === 1) y++; return y; };
  const L = PLACES.lighthouse;
  const spots = [
    [15, 26, 30],                                   // dentro da cabana
    [33, world.topY(33, 8) + 1, 8],                 // atrás da galeria
    [46, up(46, 18, 31), 31],                       // no fundo do lago
    [L.x, L.top, L.z + 2],                          // na varanda do farol
    [6, up(6, 30, 11), 11]                          // na ilhota da cerejeira
  ];
  const HINTS = ['Tem um dentro da cabana.', 'Alguém deixou um atrás da galeria.', 'Olhe o fundo do lago.', 'Um está no alto do farol. Procure o trampolim ao lado da torre.', 'Um está na ilhota da cerejeira. O trampolim fica perto da galeria.'];

  let found = new Set();
  try { found = new Set(JSON.parse(store.get(KEY) || '[]').filter((n) => n >= 0 && n < spots.length)); } catch (e) { /* recomeça */ }

  const geo = new THREE.OctahedronGeometry(0.34, 0);
  geo.scale(1, 1.45, 1);
  const mat = new THREE.MeshStandardMaterial({ color: 0x7fe3ff, emissive: 0x2ab8ff, emissiveIntensity: 1.3, roughness: 0.15, flatShading: true });
  const glow = new THREE.SpriteMaterial({ map: glowTexture(), color: 0x6fdcff, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending });
  const group = new THREE.Group();
  parent.add(group);
  const gems = spots.map(([x, y, z], i) => {
    const g = new THREE.Group();
    g.position.set(x + 0.5, y + 0.75, z + 0.5);
    const m = new THREE.Mesh(geo, mat), s = new THREE.Sprite(glow);
    s.scale.setScalar(2.1);
    g.add(m, s);
    g.userData = { i, y: y + 0.75, pop: -1 };
    g.visible = !found.has(i);
    group.add(g);
    return g;
  });

  // trampolins: placa brilhante com anéis que sobem
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xb5ecff, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide });
  const ringGeo = new THREE.RingGeometry(0.34, 0.46, 4, 1, Math.PI / 4);
  ringGeo.rotateX(-Math.PI / 2);
  const plateGeo = new THREE.BoxGeometry(0.96, 0.08, 0.96);
  const plateMat = new THREE.MeshStandardMaterial({ color: 0xffc15a, emissive: 0xff9a2e, emissiveIntensity: 0.5, roughness: 0.4 });
  const rings = [];
  pads.forEach((p) => {
    const plate = new THREE.Mesh(plateGeo, plateMat);
    plate.position.set(p.x + 0.5, p.y + 0.04, p.z + 0.5);
    plate.receiveShadow = true;
    group.add(plate);
    for (let k = 0; k < 3; k++) { const r = new THREE.Mesh(ringGeo, ringMat); r.position.set(p.x + 0.5, p.y, p.z + 0.5); r.userData = { y: p.y, k: k / 3 }; group.add(r); rings.push(r); }
  });

  // ---------- fogos ----------
  const N = lowEnd ? 360 : 800;
  const fp = new Float32Array(N * 3).fill(-9999), fc = new Float32Array(N * 3), fv = new Float32Array(N * 3), fl = new Float32Array(N), fbase = new Float32Array(N * 3);
  const fgeo = new THREE.BufferGeometry();
  fgeo.setAttribute('position', new THREE.BufferAttribute(fp, 3).setUsage(THREE.DynamicDrawUsage));
  fgeo.setAttribute('color', new THREE.BufferAttribute(fc, 3).setUsage(THREE.DynamicDrawUsage));
  const sparks = new THREE.Points(fgeo, new THREE.PointsMaterial({ size: 1, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  sparks.frustumCulled = false; sparks.visible = false;
  parent.add(sparks);
  let cur = 0, queue = [], live = 0;
  const COLORS = ['#5FD0FF', '#FFC15A', '#F4A6C6', '#7ACB5A', '#FF7A5C', '#FFFFFF'].map((c) => new THREE.Color(c));
  function explode(x, y, z) {
    const c = COLORS[Math.floor(Math.random() * COLORS.length)], n = lowEnd ? 45 : 90;
    for (let i = 0; i < n; i++) {
      const j = cur; cur = (cur + 1) % N;
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u), sp = 9 + Math.random() * 3;
      fp.set([x, y, z], j * 3); fv.set([Math.cos(a) * r * sp, u * sp, Math.sin(a) * r * sp], j * 3);
      fbase.set([c.r, c.g, c.b], j * 3); fl[j] = 1.5 + Math.random() * 0.6;
    }
    live = 2.3; sparks.visible = true;
  }

  return {
    group, total: spots.length, gems,
    get count() { return found.size; },
    set visible(v) { group.visible = v; },
    get visible() { return group.visible; },
    hint() { const i = spots.findIndex((_, k) => !found.has(k)); return i < 0 ? null : HINTS[i]; },
    collect(i) {
      if (found.has(i)) return;
      found.add(i);
      store.set(KEY, JSON.stringify([...found]));
      gems[i].userData.pop = 0;
      onFound(found.size, spots.length);
    },
    reset() { found.clear(); store.set(KEY, '[]'); gems.forEach((g) => { g.visible = true; g.scale.setScalar(1); g.userData.pop = -1; }); },
    near(p) { for (const g of gems) if (!found.has(g.userData.i) && Math.hypot(g.position.x - p.x, g.position.y - p.y - 0.8, g.position.z - p.z) < 1.25) this.collect(g.userData.i); },
    fireworks(n = 9, sound) { if (reduceMotion) return; for (let i = 0; i < n; i++) queue.push({ t: 0.3 + i * 0.55, sound }); },
    update(dt, t) {
      for (const g of gems) {
        if (!g.visible) continue;
        const u = g.userData;
        g.children[0].rotation.y = t * 1.6 + u.i;
        g.position.y = u.y + (reduceMotion ? 0 : Math.sin(t * 2 + u.i) * 0.1);
        if (u.pop >= 0) { u.pop += dt * 2; g.position.y += u.pop * 1.6; g.scale.setScalar(Math.max(0.001, 1 + u.pop - u.pop * u.pop * 2)); if (u.pop >= 1) g.visible = false; }
      }
      rings.forEach((r) => { const f = reduceMotion ? r.userData.k : (t * 0.6 + r.userData.k) % 1; r.position.y = r.userData.y + 0.12 + f * 1.3; r.scale.setScalar(1.2 - f * 0.8); });
      for (const q of queue) { q.t -= dt; if (q.t <= 0) { explode(8 + Math.random() * 48, 44 + Math.random() * 16, 8 + Math.random() * 48); q.sound?.(); } }
      queue = queue.filter((q) => q.t > 0);
      if (live > 0) {
        live -= dt;
        for (let j = 0; j < N; j++) {
          if (fl[j] <= 0) continue;
          fl[j] -= dt;
          const drag = Math.exp(-dt * 1.3);
          for (let a = 0; a < 3; a++) { fv[j * 3 + a] *= drag; fp[j * 3 + a] += fv[j * 3 + a] * dt; fc[j * 3 + a] = fbase[j * 3 + a] * Math.max(0, fl[j]) * 1.3; }
          fv[j * 3 + 1] -= 4 * dt;
          if (fl[j] <= 0) fp[j * 3 + 1] = -9999;
        }
        fgeo.attributes.position.needsUpdate = true; fgeo.attributes.color.needsUpdate = true;
        if (live <= 0) sparks.visible = false;
      }
    }
  };
}

export function glowTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const c = cv.getContext('2d'), g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}
