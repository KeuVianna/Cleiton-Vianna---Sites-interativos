// Vida na ilha: patos no lago, ovelhas no gramado, pássaros de dia, vaga-lumes à noite,
// fumaça na chaminé, balão e estrelas cadentes.
import * as THREE from 'three';
import { B, DEF, PLACES, WATER_Y } from './world.js';
import { voxelMesh, voxelGeometry, voxelMat } from './voxel.js';
import { glowTexture } from './hunt.js';

const rand = (a, b) => a + Math.random() * (b - a);

export function createLife({ world, parent, reduceMotion, lowEnd }) {
  const group = new THREE.Group();
  parent.add(group);

  // ---------- ovelhas ----------
  const SHEEP = [[0, 0.62, -0.05, 0.72, 0.56, 1.0, '#F4F1EA'], [0, 0.95, -0.05, 0.56, 0.14, 0.8, '#FFFFFF'], [0, 0.8, 0.58, 0.4, 0.42, 0.36, '#4A3F3A'], [0, 1.03, 0.52, 0.42, 0.12, 0.3, '#F4F1EA'],
    [-0.11, 0.86, 0.77, 0.08, 0.08, 0.02, '#FFFFFF'], [0.11, 0.86, 0.77, 0.08, 0.08, 0.02, '#FFFFFF'], [-0.27, 0.86, 0.55, 0.16, 0.09, 0.12, '#4A3F3A'], [0.27, 0.86, 0.55, 0.16, 0.09, 0.12, '#4A3F3A'],
    [-0.22, 0.18, 0.28, 0.16, 0.36, 0.16, '#4A3F3A'], [0.22, 0.18, 0.28, 0.16, 0.36, 0.16, '#4A3F3A'], [-0.22, 0.18, -0.36, 0.16, 0.36, 0.16, '#4A3F3A'], [0.22, 0.18, -0.36, 0.16, 0.36, 0.16, '#4A3F3A']];
  const walkable = (x, z, y) => {
    const t = world.topY(x, z), id = world.get(x, t, z);
    return (id === B.GRASS || id === B.PATH) && Math.abs(t + 1 - y) <= 1 ? t + 1 : -1;
  };
  const sheep = [];
  for (const [sx, sz] of [[27, 40], [36, 21], [23, 24], [38, 39]].slice(0, lowEnd ? 3 : 4)) {
    // procura o gramado livre mais perto do ponto
    let best = null;
    for (let dz = -5; dz <= 5; dz++) for (let dx = -5; dx <= 5; dx++) {
      const x = sx + dx, z = sz + dz, t = world.topY(x, z);
      if (t < 0 || t > 30 || world.get(x, t, z) !== B.GRASS) continue;
      const d = dx * dx + dz * dz;
      if (!best || d < best.d) best = { x, z, y: t + 1, d };
    }
    if (!best) continue;
    const m = voxelMesh(SHEEP);
    m.position.set(best.x + 0.5, best.y, best.z + 0.5);
    group.add(m);
    sheep.push({ m, from: m.position.clone(), to: m.position.clone(), t: 1, wait: rand(1, 4), yaw: rand(0, 6), jump: 0 });
  }
  function sheepStep(s) {
    const x = Math.floor(s.m.position.x), z = Math.floor(s.m.position.z);
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]].sort(() => Math.random() - 0.5);
    for (const [dx, dz] of dirs) {
      const y = walkable(x + dx, z + dz, s.m.position.y);
      if (y < 0 || sheep.some((o) => o !== s && Math.hypot(o.to.x - x - dx - 0.5, o.to.z - z - dz - 0.5) < 1.4)) continue;
      s.from.copy(s.m.position); s.to.set(x + dx + 0.5, y, z + dz + 0.5); s.t = 0; s.yaw = Math.atan2(dx, dz);
      return;
    }
  }

  // ---------- patos ----------
  const duckGeo = voxelGeometry([[0, 0.12, 0, 0.42, 0.3, 0.62, '#FFFFFF'], [0, 0.24, -0.34, 0.26, 0.12, 0.14, '#FFFFFF'], [0, 0.42, 0.26, 0.27, 0.36, 0.26, '#FFFFFF'], [0, 0.42, 0.45, 0.18, 0.08, 0.16, '#FF9A2E'],
    [-0.14, 0.49, 0.3, 0.02, 0.07, 0.07, '#10141F'], [0.14, 0.49, 0.3, 0.02, 0.07, 0.07, '#10141F'], [0.22, 0.16, -0.03, 0.05, 0.18, 0.4, '#E4ECF2'], [-0.22, 0.16, -0.03, 0.05, 0.18, 0.4, '#E4ECF2']]);
  const lake = PLACES.lake;
  const ducks = [0, 1, 2].map((i) => {
    const m = new THREE.Mesh(duckGeo, voxelMat);
    m.castShadow = true;
    if (i) m.scale.setScalar(0.68);
    group.add(m);
    return { m, lag: i * 0.42, dive: 0 };
  });

  // ---------- pássaros ----------
  const birds = [];
  const wingGeo = new THREE.BoxGeometry(0.75, 0.06, 0.34); wingGeo.translate(0.4, 0, 0);
  const birdMat = new THREE.MeshStandardMaterial({ color: 0xf7f7fb, roughness: 1 });
  const flock = new THREE.Group();
  for (let i = 0; i < (lowEnd ? 5 : 7); i++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.8), birdMat);
    const l = new THREE.Mesh(wingGeo, birdMat), r = new THREE.Mesh(wingGeo, birdMat);
    r.scale.x = -1;
    g.add(body, l, r);
    flock.add(g);
    birds.push({ g, l, r, row: Math.ceil(i / 2), side: i % 2 ? 1 : -1, ph: rand(0, 6) });
  }
  group.add(flock);

  // ---------- fumaça da chaminé ----------
  const C = PLACES.cabin, SM = 12;
  const smokeMat = new THREE.MeshStandardMaterial({ color: 0xf0f2f5, transparent: true, opacity: 0.55, roughness: 1, depthWrite: false });
  const smoke = new THREE.InstancedMesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), smokeMat, SM);
  smoke.frustumCulled = false;
  group.add(smoke);
  const d = new THREE.Object3D();

  // ---------- vaga-lumes ----------
  const FN = lowEnd ? 40 : 90, fpos = [], fseed = [];
  for (let i = 0; i < 900 && fseed.length < FN; i++) {
    const x = Math.floor(rand(8, 56)), z = Math.floor(rand(8, 56)), y = world.topY(x, z);
    if (y < 0 || y > 34) continue;
    fpos.push(x + 0.5, y + rand(1.4, 3.4), z + 0.5); fseed.push(Math.random() * 100);
  }
  const fg = new THREE.BufferGeometry();
  fg.setAttribute('position', new THREE.Float32BufferAttribute(fpos, 3));
  fg.setAttribute('seed', new THREE.Float32BufferAttribute(fseed, 1));
  const fireU = { uTime: { value: 0 }, uOn: { value: 0 }, uScale: { value: 1 }, uMap: { value: glowTexture() } };
  const fire = new THREE.Points(fg, new THREE.ShaderMaterial({
    uniforms: fireU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float seed; uniform float uTime, uScale; varying float vA;
      void main(){ vec3 p = position + vec3(sin(uTime * .5 + seed) * 1.4, sin(uTime * .8 + seed * 2.) * .6, cos(uTime * .4 + seed * 1.7) * 1.4);
      vA = pow(.5 + .5 * sin(uTime * 1.6 + seed * 3.), 3.);
      vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(uScale * .9 / -mv.z, 3., 60.); }`,
    fragmentShader: `uniform float uOn; uniform sampler2D uMap; varying float vA;
      void main(){ float a = texture2D(uMap, gl_PointCoord).a * vA * uOn; gl_FragColor = vec4(vec3(1., .86, .38) * 1.5 * a, a); }`
  }));
  fire.frustumCulled = false;
  group.add(fire);

  // ---------- balão ----------
  const parts = [], R = 3.4, cols = ['#38BDF8', '#F4F7FB', '#FFC15A', '#F4F7FB'];
  for (let y = -3; y <= 4; y++) for (let z = -4; z <= 4; z++) for (let x = -4; x <= 4; x++) {
    const q = y < 0 ? 0.8 : 1, r = Math.hypot(x, y * q, z);
    if (r > R + 0.35 || r < R - 0.75) continue;
    const a = Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 8) % 4;
    parts.push([x, y, z, 1, 1, 1, cols[a]]);
  }
  const envelope = new THREE.Mesh(voxelGeometry(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, emissive: 0xff9a3c, emissiveIntensity: 0 }));
  envelope.castShadow = true;
  const basket = voxelMesh([[0, -7.2, 0, 1.7, 1, 1.7, '#8C5E34'], [0, -6.65, 0, 1.9, 0.18, 1.9, '#5E4128'],
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => [x * 0.8, -4.9, z * 0.8, 0.09, 3.4, 0.09, '#EFE6D2'])]);
  const flame = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.9, 0.4), new THREE.MeshBasicMaterial({ color: 0xffb340 }));
  flame.position.y = -4.4;
  const balloon = new THREE.Group();
  balloon.add(envelope, basket, flame);
  group.add(balloon);

  // ---------- estrela cadente ----------
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -26, 7, 0], 3));
  sg.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1, 0, 0, 0], 3));
  const shootMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, fog: false, depthWrite: false });
  const shoot = new THREE.Line(sg, shootMat);
  shoot.frustumCulled = false;
  group.add(shoot);
  let shootT = -4;

  return {
    group, sheep, ducks, balloon,
    // toque numa ovelha ou num pato: devolve o que foi tocado
    poke(ray, maxT) {
      let best = null;
      for (const [list, name] of [[sheep, 'ovelha'], [ducks, 'pato']]) for (const s of list) {
        const h = ray.intersectObject(s.m, false)[0];
        if (h && h.distance < maxT && (!best || h.distance < best.d)) best = { d: h.distance, s, name };
      }
      if (!best) return null;
      if (best.name === 'ovelha') best.s.jump = 1; else best.s.dive = 1;
      return best.name;
    },
    update(dt, t, night, px) {
      if (reduceMotion) { t = 20; dt = 0; }
      for (const s of sheep) {
        if (s.t < 1) {
          s.t = Math.min(1, s.t + dt * 1.6);
          s.m.position.lerpVectors(s.from, s.to, s.t);
          s.m.position.y += Math.sin(s.t * Math.PI) * 0.28;
        } else if ((s.wait -= dt) < 0) { s.wait = Math.random() < 0.6 ? rand(0.05, 0.3) : rand(2, 6) + night * 4; sheepStep(s); }
        // se tirarem o chão, ela desce até o próximo bloco
        const fx = Math.floor(s.to.x), fz = Math.floor(s.to.z), below = DEF[world.get(fx, Math.round(s.to.y) - 1, fz)].kind;
        if (s.t >= 1 && below !== 1 && s.to.y > 2) { s.from.copy(s.m.position); s.to.y -= 1; s.t = 0.4; }
        if (s.jump > 0) { s.jump = Math.max(0, s.jump - dt * 1.7); s.m.position.y = s.to.y + Math.sin(s.jump * Math.PI) * 1.2; s.m.rotation.z = Math.sin(s.jump * Math.PI * 2) * 0.25; }
        let dy = (s.yaw - s.m.rotation.y) % (Math.PI * 2);
        if (dy > Math.PI) dy -= Math.PI * 2; if (dy < -Math.PI) dy += Math.PI * 2;
        s.m.rotation.y += dy * (dt ? 1 - Math.exp(-dt * 7) : 1);
      }
      for (const k of ducks) {
        const a = t * 0.24 - k.lag, r = 2.3 + Math.sin(a * 1.7) * 0.5;
        const a2 = a + 0.05, r2 = 2.3 + Math.sin(a2 * 1.7) * 0.5;
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        k.dive = Math.max(0, k.dive - dt * 0.9);
        k.m.position.set(lake.x + 0.5 + x, WATER_Y + 0.86 + Math.sin(t * 2.2 + k.lag * 5) * 0.03 - Math.sin(k.dive * Math.PI) * 0.7, lake.z + 0.5 + z);
        k.m.rotation.set(Math.sin(k.dive * Math.PI) * 1.2, Math.atan2(Math.cos(a2) * r2 - x, Math.sin(a2) * r2 - z), 0, 'YXZ');
      }
      flock.visible = night < 0.55;
      if (flock.visible) {
        const a = -t * 0.13;
        flock.position.set(32 + Math.cos(a) * 34, 45 + Math.sin(t * 0.3) * 3, 32 + Math.sin(a) * 34);
        flock.rotation.set(0, -a + Math.PI, 0.18);
        birds.forEach((b) => {
          const f = Math.sin(t * 7 + b.ph) * 0.65 * (Math.sin(t * 0.7 + b.ph) > -0.4 ? 1 : 0.12);
          b.l.rotation.z = f; b.r.rotation.z = -f;
          b.g.position.set(b.side * b.row * 1.5, Math.sin(t + b.ph) * 0.3, -b.row * 1.5);
        });
      }
      for (let i = 0; i < SM; i++) {
        const f = (t * 0.11 + i / SM) % 1;
        d.position.set(C.x1 - 1.5 + f * f * 4 + Math.sin(f * 7 + i) * 0.25, C.y + 11.2 + f * 7, C.z0 + 2.5 + Math.sin(f * 5 + i * 2) * 0.4);
        d.rotation.set(f * 2 + i, f * 3 + i, 0);
        d.scale.setScalar(Math.sin(Math.min(1, f * 1.4) * Math.PI * 0.75 + 0.1) * (1 - f) * 1.9 + 0.001);
        d.updateMatrix(); smoke.setMatrixAt(i, d.matrix);
      }
      smoke.instanceMatrix.needsUpdate = true;
      smokeMat.opacity = 0.55 - night * 0.25;
      fire.visible = night > 0.1;
      fireU.uTime.value = t; fireU.uOn.value = Math.max(0, (night - 0.1) / 0.9); fireU.uScale.value = px;
      // fica atrás da ilha, longe dos textos de cada seção
      const ba = t * 0.06;
      balloon.position.set(47 + Math.cos(ba) * 6, 49 + Math.sin(t * 0.35) * 2, -1 + Math.sin(ba) * 5);
      balloon.rotation.y = t * 0.08;
      envelope.material.emissiveIntensity = night * (0.45 + Math.sin(t * 2.1) * 0.08);
      flame.scale.y = 0.6 + Math.abs(Math.sin(t * 9)) * 0.6; flame.visible = Math.sin(t * 0.8) > -0.2;
      shootT += dt;
      if (shootT > 0 && night > 0.6) {
        if (shootT < dt + 0.001) shoot.userData.o = [rand(-120, 60), rand(85, 125), rand(-190, -120)];
        const o = shoot.userData.o || [0, 100, -150];
        shoot.position.set(o[0] + shootT * 130, o[1] - shootT * 35, o[2]);
        shootMat.opacity = Math.sin(Math.min(1, shootT / 0.9) * Math.PI);
        if (shootT > 0.9) { shootT = -rand(3, 8); shootMat.opacity = 0; }
      } else shootMat.opacity = 0;
    }
  };
}
