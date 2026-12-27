// O guia da ilha: um bonequinho de capacete que acompanha as seções e, no modo caminhar, é controlado
// por quem visita. Posições em coordenadas de bloco; "pos" é o centro dos pés.
import * as THREE from 'three';
import { DEF, PLACES } from './world.js';
import { voxelMesh } from './voxel.js';

const HALF = 0.3, HEIGHT = 1.7, GRAV = 24, JUMP = 8, WALK = 5.2, RUN = 8.2;
const SKIN = '#B97A50', SHIRT = '#2AAEEA', PANTS = '#2B3557', BOOT = '#3A2A20', HAIR = '#2A1B14';

function buildAvatar() {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const torso = voxelMesh([[0, 0.99, 0, 0.56, 0.62, 0.32, SHIRT], [0, 0.72, 0, 0.58, 0.09, 0.34, '#5A3B22'], [0, 0.72, 0.175, 0.12, 0.1, 0.02, '#FFC15A'],
    [0, 1.08, 0.165, 0.2, 0.2, 0.02, '#F4F7FB'], [0, 1.08, 0.18, 0.1, 0.1, 0.02, '#0B1020']]);
  const head = new THREE.Group();
  head.position.y = 1.3;
  head.add(voxelMesh([[0, 0.24, 0, 0.5, 0.48, 0.48, SKIN], [0, 0.36, -0.03, 0.53, 0.2, 0.5, HAIR],
    [-0.12, 0.22, 0.245, 0.1, 0.12, 0.02, '#FFFFFF'], [0.12, 0.22, 0.245, 0.1, 0.12, 0.02, '#FFFFFF'],
    [-0.1, 0.21, 0.255, 0.055, 0.09, 0.02, '#1B1420'], [0.1, 0.21, 0.255, 0.055, 0.09, 0.02, '#1B1420'],
    [0, 0.08, 0.245, 0.16, 0.035, 0.02, '#6B3526']]));
  const helmetMat = new THREE.MeshStandardMaterial({ color: 0xffc02e, roughness: 0.45 });
  const helmet = new THREE.Group();
  for (const [x, y, z, w, h, d] of [[0, 0.44, 0.03, 0.62, 0.06, 0.66], [0, 0.53, 0, 0.54, 0.14, 0.54], [0, 0.62, 0, 0.36, 0.06, 0.4]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), helmetMat);
    m.position.set(x, y, z); m.castShadow = true; helmet.add(m);
  }
  head.add(helmet);
  const limb = (x, y, parts) => { const g = new THREE.Group(); g.position.set(x, y, 0); g.add(voxelMesh(parts)); body.add(g); return g; };
  const arm = [[0, -0.13, 0, 0.18, 0.32, 0.22, SHIRT], [0, -0.42, 0, 0.17, 0.26, 0.2, SKIN]];
  const leg = [[0, -0.24, 0, 0.23, 0.48, 0.26, PANTS], [0, -0.58, 0.03, 0.24, 0.2, 0.32, BOOT]];
  const armL = limb(0.38, 1.24, arm), armR = limb(-0.38, 1.24, arm);
  const legL = limb(0.14, 0.68, leg), legR = limb(-0.14, 0.68, leg);
  body.add(torso, head);
  return { root, body, head, armL, armR, legL, legR, helmetMat };
}

export function createPlayer({ world, parent, onStep, onLand, onJump, onRespawn, onPad, reduceMotion }) {
  const A = buildAvatar();
  parent.add(A.root);
  const pos = new THREE.Vector3(32.5, 25, 34.5), vel = new THREE.Vector3();
  const from = new THREE.Vector3(), to = new THREE.Vector3();
  let yaw = 0, grounded = false, flight = 0, phase = 0, stepSide = 0, wave = 0, grow = 1, pending = null, control = false, padLock = 0, fellFrom = 0;

  const kind = (x, y, z) => DEF[world.get(x, y, z)].kind;
  const solid = (x, y, z) => { const k = kind(x, y, z); return k === 1 || k === 2; };
  function blocked(x, y, z) {
    for (let by = Math.floor(y + 1e-4); by <= Math.floor(y + HEIGHT); by++)
      for (let bz = Math.floor(z - HALF); bz <= Math.floor(z + HALF); bz++)
        for (let bx = Math.floor(x - HALF); bx <= Math.floor(x + HALF); bx++) if (solid(bx, by, bz)) return true;
    return false;
  }
  // primeira altura livre a partir de y (para não nascer dentro de um bloco)
  function freeY(x, y, z) {
    let yy = y;
    while (yy < 60 && blocked(x, yy, z)) yy++;
    return yy;
  }

  // ---------- trampolins de vento ----------
  const L = PLACES.lighthouse;
  const surface = (x, z, y0) => { let y = y0; while (solid(x, y, z) || kind(x, y, z) === 3) y++; return y; };
  const pads = [
    { x: 20, z: 18, to: [10.5, 0, 9.5], up: 30, label: 'ilhota' },
    { x: 6, z: 9, y0: 30, to: [32.5, 0, 34.5], up: 25, label: 'praça' },
    { x: L.x - 3, z: L.z, y0: L.y, to: [L.x - 1.5, 0, L.z + 0.5], up: L.top, label: 'farol', view: -0.85 }
  ].map((p) => {
    const y = p.y0 ? surface(p.x, p.z, p.y0) : world.topY(p.x, p.z) + 1;
    return { ...p, y, dest: new THREE.Vector3(p.to[0], surface(Math.floor(p.to[0]), Math.floor(p.to[2]), p.up), p.to[2]) };
  });

  function respawn() {
    pos.set(32.5, freeY(32.5, 25, 34.5), 34.5);
    vel.set(0, 0, 0); flight = 0; grow = 0;
    onRespawn?.();
  }

  function physics(dt, input) {
    padLock = Math.max(0, padLock - dt);
    if (flight > 0) {
      flight = Math.max(0, flight - dt / 1.7);
      const t = 1 - flight;
      pos.lerpVectors(from, to, t);
      pos.y += Math.sin(t * Math.PI) * 9;
      if (flight === 0) { pos.copy(to); pos.y = freeY(to.x, to.y, to.z); vel.set(0, 0, 0); padLock = 0.6; onLand?.(pos, 1); }
      return;
    }
    const water = kind(Math.floor(pos.x), Math.floor(pos.y + 0.6), Math.floor(pos.z)) === 3;
    const speed = (input.run ? RUN : WALK) * (water ? 0.6 : 1);
    const k = 1 - Math.exp(-dt * (grounded ? 14 : 5));
    vel.x += (input.x * speed - vel.x) * k;
    vel.z += (input.z * speed - vel.z) * k;
    const moving = Math.hypot(input.x, input.z) > 0.1;
    if (water) vel.y += ((input.jump ? 4 : -1.6) - vel.y) * (1 - Math.exp(-dt * 6));
    else {
      vel.y = Math.max(-20, vel.y - GRAV * dt);
      if (input.jump && grounded) { vel.y = JUMP; grounded = false; onJump?.(); }
    }
    let hop = false;
    for (const ax of ['x', 'z']) {
      const old = pos[ax];
      pos[ax] += vel[ax] * dt;
      if (!blocked(pos.x, pos.y, pos.z)) continue;
      // degrau de um bloco: pula sozinho
      if (moving && (grounded || water) && !blocked(pos.x, pos.y + 1.05, pos.z)) hop = true;
      pos[ax] = old;
      if (!hop) vel[ax] = 0;
    }
    if (hop) { vel.y = 7.6; grounded = false; }
    const oldY = pos.y;
    pos.y += vel.y * dt;
    const was = grounded;
    grounded = false;
    if (blocked(pos.x, pos.y, pos.z)) {
      if (vel.y <= 0) {
        pos.y = Math.min(oldY, Math.floor(pos.y) + 1);
        grounded = true;
        if (!was && fellFrom - pos.y > 1.4) onLand?.(pos, Math.min(1, (fellFrom - pos.y) / 6));
      } else pos.y = oldY;
      vel.y = 0;
    }
    if (grounded || vel.y > 0) fellFrom = pos.y;
    if (pos.y < -14) { respawn(); return; }
    if (grounded && !padLock) {
      for (const p of pads) if (Math.abs(pos.x - p.x - 0.5) < 0.55 && Math.abs(pos.z - p.z - 0.5) < 0.55 && Math.abs(pos.y - p.y) < 0.6) {
        from.copy(pos); to.copy(p.dest); flight = 1; grounded = false;
        yaw = Math.atan2(to.x - from.x, to.z - from.z);
        onPad?.(p);
        break;
      }
    }
  }

  const V = {
    pos, pads, avatar: A,
    get yaw() { return yaw; },
    get flying() { return flight > 0; },
    set control(v) { control = v; if (v && pending) { place(pending); pending = null; } if (v) grow = 1; if (!v) { flight = 0; vel.set(0, 0, 0); } },
    get control() { return control; },
    // leva o guia até outro lugar: encolhe, aparece lá e acena
    goTo(spot, now) { if (now) { place(spot); grow = 0; } else pending = spot; },
    wave(sec = 2.4) { wave = sec; },
    crown() { A.helmetMat.color.set(0x5fd0ff); A.helmetMat.emissive.set(0x1c86c4); A.helmetMat.emissiveIntensity = 0.7; },
    uncrown() { A.helmetMat.color.set(0xffc02e); A.helmetMat.emissive.set(0); },
    // o bloco (x,y,z) ocupa o corpo do boneco?
    overlaps(x, y, z) { return x + 1 > pos.x - HALF && x < pos.x + HALF && z + 1 > pos.z - HALF && z < pos.z + HALF && y + 1 > pos.y && y < pos.y + HEIGHT; },
    respawn,
    update(dt, elapsed, input, camPos) {
      let speed = 0;
      if (control) {
        const n = Math.max(1, Math.ceil(dt / 0.017));
        for (let i = 0; i < n; i++) physics(dt / n, input);
        speed = flight > 0 ? 0 : Math.hypot(vel.x, vel.z);
        if (speed > 0.4) yaw = turn(yaw, Math.atan2(vel.x, vel.z), 1 - Math.exp(-dt * 12));
      } else {
        yaw = turn(yaw, Math.atan2(camPos.x - pos.x, camPos.z - pos.z), 1 - Math.exp(-dt * 5));
        if (pending) {
          grow -= dt * 5;
          if (grow <= 0) { place(pending); pending = null; grow = 0; wave = 2.8; }
        }
      }
      if (!pending) grow = Math.min(1, grow + dt * 3.2);
      wave = Math.max(0, wave - dt);
      const s = reduceMotion ? (pending ? 0.001 : 1) : Math.max(0.001, 1 - Math.pow(1 - grow, 3) + Math.sin(grow * Math.PI) * 0.22);
      A.root.scale.setScalar(s);
      A.root.position.copy(pos);
      A.root.rotation.y = yaw;

      const amp = Math.min(1, speed / 5), before = phase;
      phase += speed * dt * 2.1;
      if (control && grounded && Math.floor(phase / Math.PI) !== Math.floor(before / Math.PI)) { stepSide ^= 1; onStep?.(pos, stepSide); }
      const sw = Math.sin(phase) * 0.85 * amp;
      const air = control && !grounded ? 1 : 0;
      const idle = reduceMotion ? 0 : Math.sin(elapsed * 2) * 0.04;
      A.legL.rotation.x = air ? 0.5 : sw; A.legR.rotation.x = air ? -0.35 : -sw;
      A.armL.rotation.set(air ? -2.3 : -sw, 0, 0.08 + idle + air * 0.35);
      const w = Math.min(1, wave * 2);
      if (w > 0 && !air) A.armR.rotation.set(-0.2 * w, 0, -2.6 * w + (reduceMotion ? 0 : Math.sin(elapsed * 11) * 0.32 * w));
      else A.armR.rotation.set(air ? -2.3 : sw, 0, -0.08 - idle - air * 0.35);
      A.body.position.y = Math.abs(Math.cos(phase)) * 0.06 * amp;
      A.body.rotation.x = amp * 0.08 + (flight > 0 ? 0.35 : 0);
      A.head.rotation.x = control ? 0 : THREE.MathUtils.clamp(-Math.atan2(camPos.y - pos.y - 1.5, Math.hypot(camPos.x - pos.x, camPos.z - pos.z)) * 0.7, -0.6, 0.2);
    }
  };
  function place(s) { pos.set(s[0], freeY(s[0], s[1], s[2]), s[2]); fellFrom = pos.y; vel.set(0, 0, 0); }
  function turn(a, b, k) { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; }
  return V;
}

