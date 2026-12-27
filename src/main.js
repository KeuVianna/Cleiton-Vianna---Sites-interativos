// Ilha em blocos: cena 3D, câmera guiada pelo scroll, ciclo de dia → noite e o modo explorar/construir.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { makeAtlasTextures, tileUV, tileAverage, blockIcon, waterfallTexture } from './textures.js';
import { World, B, DEF, SX, SY, SZ, CHUNK, PLACES, PEDESTALS, WATER_Y, buildChunk } from './world.js';
import { initUI, toast } from './ui.js';
import { createAudio } from './audio.js';
import { createAssembly } from './assemble.js';
import { words, cascade, scramble } from './shared/motion.js';
import { createPlayer } from './player.js';
import { createHunt } from './hunt.js';
import { createLife } from './life.js';
import { createGallery } from './gallery.js';
import { createGuide } from './guide.js';

const $ = (s) => document.querySelector(s);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;
const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* sem armazenamento */ } } };
const lowEnd = coarse || Math.min(screen.width, screen.height) < 700 || (navigator.hardwareConcurrency || 8) <= 4;

initUI();

// movimento de entrada dos painéis (ver src/shared/motion.js)
words('.panel h2');
scramble('.panel .eyebrow.pixel', { delay: 150, duration: 900 });
cascade('.chips', { step: 50, delay: 250, y: 16 });
cascade('.cards', { step: 80, delay: 200 });
cascade('.services', { step: 70, delay: 200 });
cascade('.steps', { step: 90, delay: 200 });
cascade('.mag-grid', { step: 60, delay: 250 });

// ---------- ícones dos blocos no HTML ----------
const iconCache = {};
function iconFor(id) {
  if (!iconCache[id]) { const t = DEF[id].tiles; iconCache[id] = blockIcon(t[0], t[1], 96); }
  return iconCache[id];
}
document.querySelectorAll('img[data-block]').forEach((img) => { img.src = iconFor(B[img.dataset.block]); });

// ---------- renderizador ----------
const canvas = $('#world');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  document.documentElement.classList.add('no-gl');
  $('#loader')?.remove();
  throw e;
}
let pixelRatio = Math.min(devicePixelRatio || 1, lowEnd ? 1.5 : 1.75);
renderer.setPixelRatio(pixelRatio);
renderer.setSize(innerWidth, innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.5, 900);
scene.fog = new THREE.Fog(0xcfe6f7, 140, 420);

const OFF = new THREE.Vector3(-32, -24, -32);
const W = (x, y, z) => new THREE.Vector3(x + OFF.x, y + OFF.y, z + OFF.z);
const worldGroup = new THREE.Group();
worldGroup.position.copy(OFF);
scene.add(worldGroup);

// ---------- materiais ----------
const { map, emissiveMap } = makeAtlasTextures(renderer.capabilities.getMaxAnisotropy());
const timeU = { value: 0 };
const matOpaque = new THREE.MeshStandardMaterial({ map, emissiveMap, emissive: 0xffffff, emissiveIntensity: 1, vertexColors: true, roughness: 0.93, metalness: 0 });
const matTrans = new THREE.MeshStandardMaterial({ map, vertexColors: true, transparent: true, roughness: 0.12, metalness: 0, depthWrite: false });
// água: brilho em pixels que anda pela superfície (só nas faces que usam a textura de água)
const waterUV = tileUV(DEF[B.WATER].tiles[0]);
matTrans.onBeforeCompile = (sh) => {
  sh.uniforms.uTime = timeU;
  sh.vertexShader = 'varying vec3 vW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n    vW = position;');
  sh.fragmentShader = 'uniform float uTime;\nvarying vec3 vW;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
    if (vMapUv.x > ${waterUV[0].toFixed(5)} && vMapUv.x < ${waterUV[2].toFixed(5)} && vMapUv.y > ${waterUV[1].toFixed(5)} && vMapUv.y < ${waterUV[3].toFixed(5)}) {
      vec2 q = floor(vW.xz * 8.0) / 8.0;
      float r = sin(q.x * 2.1 + uTime * 1.3 + sin(q.y * 1.7 + uTime * 0.8) * 1.6) * sin(q.y * 2.4 - uTime * 1.1 + sin(q.x * 1.3) * 1.2);
      diffuseColor.rgb = mix(diffuseColor.rgb * (0.92 + 0.12 * r), vec3(0.86, 0.96, 1.0), step(0.86, r) * 0.65);
    }`);
};
const matPlant = new THREE.MeshStandardMaterial({ map, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 });
matPlant.onBeforeCompile = (sh) => {
  sh.uniforms.uTime = timeU;
  sh.vertexShader = 'attribute float sway;\nuniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    float ph = position.x * 0.7 + position.z * 0.9;
    transformed.x += sway * sin(uTime * 1.7 + ph) * 0.09;
    transformed.z += sway * cos(uTime * 1.3 + ph) * 0.07;`);
};

// ---------- o mundo ----------
const world = new World(7, window.SITE_CONFIG?.clientes || []);
world.generate();
// o que a pessoa construiu fica salvo no aparelho (só as diferenças em relação à ilha original)
const original = world.data.slice();
const SAVE = 'ilha-blocos';
try {
  for (const [i, id] of JSON.parse(store.get(SAVE) || '[]')) if (i >= 0 && i < world.data.length && DEF[id]) world.data[i] = id;
} catch (e) { /* começa da ilha original */ }
let saveTimer = 0;
function saveIsland() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const diff = [];
    for (let i = 0; i < original.length; i++) if (original[i] !== world.data[i]) diff.push([i, world.data[i]]);
    store.set(SAVE, JSON.stringify(diff));
  }, 400);
}
const NCX = SX / CHUNK, NCZ = SZ / CHUNK;
const chunks = [];
for (let cz = 0; cz < NCZ; cz++) for (let cx = 0; cx < NCX; cx++) {
  const c = {
    cx, cz,
    opaque: new THREE.Mesh(new THREE.BufferGeometry(), matOpaque),
    trans: new THREE.Mesh(new THREE.BufferGeometry(), matTrans),
    plants: new THREE.Mesh(new THREE.BufferGeometry(), matPlant)
  };
  c.opaque.castShadow = c.opaque.receiveShadow = true;
  c.trans.receiveShadow = true;
  c.trans.renderOrder = 2;
  c.plants.receiveShadow = true;
  worldGroup.add(c.opaque, c.trans, c.plants);
  chunks.push(c);
}
function rebuild(c) {
  const g = buildChunk(world, c.cx, c.cz);
  for (const k of ['opaque', 'trans', 'plants']) { c[k].geometry.dispose(); c[k].geometry = g[k]; }
}
chunks.forEach(rebuild);
function rebuildAround(x, z) {
  const keys = new Set();
  for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const cx = Math.floor((x + dx) / CHUNK), cz = Math.floor((z + dz) / CHUNK);
    if (cx >= 0 && cz >= 0 && cx < NCX && cz < NCZ) keys.add(cz * NCX + cx);
  }
  keys.forEach((k) => rebuild(chunks[k]));
}

// ---------- céu ----------
const skyU = {
  top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, bottom: { value: new THREE.Color() },
  sunColor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunGlow: { value: 1 }, uNight: { value: 0 }, uTime: timeU
};
const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 16), new THREE.ShaderMaterial({
  uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: `varying vec3 vDir;
    void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
  fragmentShader: `uniform vec3 top, horizon, bottom, sunColor, sunDir; uniform float sunGlow, uNight, uTime; varying vec3 vDir;
    void main(){
      vec3 d = normalize(vDir);
      float h = d.y;
      vec3 col = h > 0.0 ? mix(horizon, top, pow(smoothstep(0.0, 1.0, h), 0.55)) : mix(horizon, bottom, pow(smoothstep(0.0, 1.0, -h), 0.45));
      float s = max(dot(d, normalize(sunDir)), 0.0);
      col += sunColor * (pow(s, 900.0) * 6.0 + pow(s, 24.0) * 0.35 * sunGlow + pow(s, 4.0) * 0.12 * sunGlow);
      // aurora em faixas de pixels, só à noite
      if (uNight > 0.3 && h > 0.0) {
        vec2 p = floor(vec2(atan(d.x, d.z) * 46.0, h * 60.0)) / vec2(46.0, 60.0);
        float w = sin(p.x * 3.0 + uTime * 0.12) * 0.09 + sin(p.x * 7.0 - uTime * 0.2) * 0.04;
        float band = smoothstep(0.0, 0.05, p.y - 0.13 - w) * (1.0 - smoothstep(0.05, 0.42, p.y - 0.13 - w));
        float rays = 0.55 + 0.45 * sin(p.x * 31.0 + sin(p.x * 11.0 + uTime * 0.4) * 2.0);
        col += mix(vec3(0.1, 0.85, 0.6), vec3(0.45, 0.25, 0.95), smoothstep(0.1, 0.45, p.y - w)) * band * rays * 0.34 * smoothstep(0.3, 1.0, uNight);
      }
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
}));
sky.renderOrder = -10;
scene.add(sky);

// estrelas
const starGeo = new THREE.BufferGeometry();
{
  const p = [];
  for (let i = 0; i < 900; i++) {
    const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2;
    const y = Math.abs(u) * 0.95 + 0.05, r = Math.sqrt(1 - y * y);
    p.push(Math.cos(a) * r * 500, y * 500, Math.sin(a) * r * 500);
  }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
}
const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: lowEnd ? 1.6 : 1.3, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
const stars = new THREE.Points(starGeo, starMat);
scene.add(stars);

// ---------- luzes ----------
const hemi = new THREE.HemisphereLight(0xffffff, 0x6b5a4a, 1);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(lowEnd ? 1024 : 2048, lowEnd ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -46, right: 46, top: 46, bottom: -46, near: 1, far: 260 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.035;
sun.shadow.radius = 2.5;
scene.add(sun, sun.target);
const lampLights = [
  [PLACES.cabin.x1 + 2.5, PLACES.cabin.y + 3.5, 30.5, 18],
  [32.5, PLACES.gallery.y + 3, PLACES.gallery.z + 3, 16],
  [21, PLACES.workshop.y + 3, 46.5, 16],
  [PLACES.lighthouse.x + 0.5, PLACES.lighthouse.top + 1, PLACES.lighthouse.z + 0.5, 24],
  [32, PLACES.plaza.y + 2.5, 33.5, 12]
].map(([x, y, z, dist]) => {
  const l = new THREE.PointLight(0xffc773, 0, dist, 1.6);
  l.position.copy(W(x, y, z));
  scene.add(l);
  return l;
});
lampLights[4].color.set(0x5fd0ff);

// ---------- nuvens de blocos ----------
const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.94, emissive: 0xffffff, emissiveIntensity: 0.3 });
const cloudBox = new THREE.BoxGeometry(2.4, 1.3, 2.4);
const clouds = [];
function rand(a, b) { return a + Math.random() * (b - a); }
function makeCloud(x, y, z, w, d, shadow) {
  const cells = [];
  for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) {
    const nx = (i - w / 2 + 0.5) / (w / 2), nz = (j - d / 2 + 0.5) / (d / 2);
    if (nx * nx + nz * nz < 1 - Math.random() * 0.35) cells.push([i, j, Math.random() < 0.25 && nx * nx + nz * nz < 0.3 ? 1 : 0]);
  }
  const m = new THREE.InstancedMesh(cloudBox, cloudMat, cells.length);
  const mat = new THREE.Matrix4();
  cells.forEach(([i, j, up], k) => { mat.makeTranslation((i - w / 2) * 2.4, up * 1.3, (j - d / 2) * 2.4); m.setMatrixAt(k, mat); });
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.userData.speed = rand(0.6, 1.4);
  scene.add(m);
  clouds.push(m);
}
for (let i = 0; i < 9; i++) makeCloud(rand(-150, 150), rand(20, 32), rand(-130, -48), Math.floor(rand(4, 9)), Math.floor(rand(3, 6)), true);
for (let i = 0; i < 16; i++) {
  const a = Math.random() * Math.PI * 2, r = rand(70, 190);
  makeCloud(Math.cos(a) * r, rand(-48, -36), Math.sin(a) * r, Math.floor(rand(6, 13)), Math.floor(rand(4, 9)), false);
}

// ---------- cachoeira ----------
function fadeTexture() {
  const cv = document.createElement('canvas');
  cv.width = 2; cv.height = 64;
  const ctx = cv.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, '#fff'); g.addColorStop(0.45, '#ddd'); g.addColorStop(1, '#000');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 2, 64);
  return new THREE.CanvasTexture(cv);
}
const wfTex = waterfallTexture();
const wf = world.waterfall;
const wfLen = 46;
wfTex.repeat.set(2, wfLen);
const waterfall = new THREE.Mesh(
  new THREE.BoxGeometry(0.7, wfLen, wf.z1 - wf.z0),
  new THREE.MeshStandardMaterial({ map: wfTex, alphaMap: fadeTexture(), transparent: true, roughness: 0.2, emissive: 0x2a6fb0, emissiveIntensity: 0.25, depthWrite: false })
);
waterfall.position.copy(W(wf.x + 0.35, wf.top - wfLen / 2, (wf.z0 + wf.z1) / 2));
scene.add(waterfall);

// ---------- feixe do farol ----------
const beamMat = new THREE.ShaderMaterial({
  uniforms: { uOpacity: { value: 0 }, uColor: { value: new THREE.Color(0xffe3a3) } },
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
    void main(){ vUv = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform float uOpacity; uniform vec3 uColor; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
    void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float a = pow(1.0 - vUv.y, 1.6) * pow(f, 1.4) * uOpacity; gl_FragColor = vec4(uColor * a, a); }`
});
const beamGeo = new THREE.CylinderGeometry(6, 0.35, 60, 28, 1, true);
beamGeo.translate(0, 30, 0);
beamGeo.rotateZ(-Math.PI / 2);
const beam = new THREE.Group();
beam.position.copy(W(PLACES.lighthouse.x + 0.5, PLACES.lighthouse.top + 1, PLACES.lighthouse.z + 0.5));
for (const r of [0, Math.PI]) { const m = new THREE.Mesh(beamGeo, beamMat); m.rotation.y = r; m.rotation.z = -0.06; beam.add(m); }
scene.add(beam);

// ---------- blocos que flutuam na oficina ----------
function blockGeometry(id, s) {
  const g = new THREE.BoxGeometry(s, s, s);
  const uv = g.attributes.uv;
  const t = DEF[id].tiles;
  const order = [t[1], t[1], t[0], t[2], t[1], t[1]];
  for (let f = 0; f < 6; f++) {
    const [u0, v0, u1, v1] = tileUV(order[f]);
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, u0 + (u1 - u0) * uv.getX(i), v0 + (v1 - v0) * uv.getY(i));
    }
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count * 3).fill(1), 3));
  return g;
}
const floaters = [B.GRASS, B.CRYSTAL, B.LAMP, B.SCR2].map((id, i) => {
  const m = new THREE.Mesh(blockGeometry(id, 0.62), matOpaque);
  const p = PEDESTALS[i];
  m.position.copy(W(p.x + 0.5, PLACES.workshop.y + 2.75, p.z + 0.5));
  m.castShadow = true;
  m.userData.baseY = m.position.y;
  scene.add(m);
  return m;
});

// ---------- pétalas caindo das cerejeiras ----------
const PETALS = lowEnd ? 70 : 140;
const petalMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.16, 0.16), new THREE.MeshStandardMaterial({ color: 0xf6b3cf, side: THREE.DoubleSide, roughness: 1 }), PETALS);
const petals = [];
const dummy = new THREE.Object3D();
function spawnPetal(p, initial) {
  const src = world.pinkLeaves[Math.floor(Math.random() * world.pinkLeaves.length)] || [32, 30, 32];
  p.pos = W(src[0] + Math.random(), src[1] - 0.05, src[2] + Math.random());
  p.life = initial ? Math.random() * 8 : 0;
  p.max = rand(6, 11);
  p.ph = Math.random() * 10;
  p.vy = rand(0.45, 0.8);
  if (initial) p.pos.y -= p.life * p.vy * 0.6;
}
for (let i = 0; i < PETALS; i++) { const p = {}; spawnPetal(p, true); petals.push(p); }
petalMesh.visible = !reduceMotion;
scene.add(petalMesh);

// ---------- partículas ao quebrar ----------
const PART = 220;
const partMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.13, 0.13, 0.13), new THREE.MeshStandardMaterial({ roughness: 1 }), PART);
partMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
const parts = Array.from({ length: PART }, () => ({ life: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3() }));
let partCursor = 0;
const tmpColor = new THREE.Color();
for (let i = 0; i < PART; i++) { dummy.scale.setScalar(0); dummy.updateMatrix(); partMesh.setMatrixAt(i, dummy.matrix); partMesh.setColorAt(i, tmpColor.set(1, 1, 1)); }
scene.add(partMesh);
function burst(x, y, z, id, n = 16) {
  const c = tileAverage(DEF[id].tiles[1]);
  for (let i = 0; i < n; i++) {
    const pi = partCursor, p = parts[pi]; partCursor = (partCursor + 1) % PART;
    p.life = rand(0.6, 1.1);
    p.pos.copy(W(x + 0.2 + Math.random() * 0.6, y + 0.2 + Math.random() * 0.6, z + 0.2 + Math.random() * 0.6));
    p.vel.set(rand(-2.2, 2.2), rand(1.5, 4.5), rand(-2.2, 2.2));
    partMesh.setColorAt(pi, tmpColor.setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace).multiplyScalar(rand(0.75, 1.1)));
  }
  partMesh.instanceColor.needsUpdate = true;
}

// ---------- seleção ----------
const selection = new THREE.Group();
selection.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)), new THREE.LineBasicMaterial({ color: 0x0b1020, transparent: true, opacity: 0.75 })));
selection.add(new THREE.Mesh(new THREE.BoxGeometry(1.006, 1.006, 1.006), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.14, depthWrite: false })));
selection.visible = false;
scene.add(selection);

// ---------- pós-processamento ----------
let composer = null, bloom = null;
function setupComposer() {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
  composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.35, 0.55, 0.92);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
}
if (!lowEnd) setupComposer();

// ---------- câmera guiada pelo scroll ----------
// pos/alvo em coordenadas de bloco; sx/sy deslocam a imagem para abrir espaço para o texto
const KEYS = {
  hero: { tgt: [31, 20, 31], dist: 118, az: 35, el: 31, sx: 0.2, sy: 0, msy: 0.35, mk: 0.8 },
  sobre: { tgt: [15, 27, 30], dist: 50, az: 96, el: 29, sx: 0.22, sy: 0, msy: -0.2 },
  projetos: { tgt: [32, 28, 12], dist: 56, az: 4, el: 19, sx: 0.24, sy: 0, msy: -0.22 },
  faco: { tgt: [20.5, 25.5, 46], dist: 42, az: 28, el: 22, sx: -0.22, sy: 0, msy: -0.2 },
  como: { tgt: [47, 23, 31], dist: 50, az: 62, el: 24, sx: 0.22, sy: 0, msy: -0.2 },
  contato: { tgt: [43.5, 32, 44.5], dist: 66, az: -42, el: 16, sx: 0.22, sy: 0, msy: -0.2 }
};
for (const k of Object.values(KEYS)) {
  const az = THREE.MathUtils.degToRad(k.az), el = THREE.MathUtils.degToRad(k.el);
  k.pos = [k.tgt[0] + Math.sin(az) * Math.cos(el) * k.dist, k.tgt[1] + Math.sin(el) * k.dist, k.tgt[2] + Math.cos(az) * Math.cos(el) * k.dist];
}
const sections = [...document.querySelectorAll('[data-scene]')];
let anchors = [];
function measure() { anchors = sections.map((s) => s.offsetTop + s.offsetHeight / 2); }
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function scrollT() {
  const mid = scrollY + innerHeight / 2;
  if (mid <= anchors[0]) return 0;
  for (let i = 0; i < anchors.length - 1; i++) {
    if (mid < anchors[i + 1]) return i + smooth(0.18, 0.82, (mid - anchors[i]) / (anchors[i + 1] - anchors[i]));
  }
  return anchors.length - 1;
}
const keyList = sections.map((s) => KEYS[s.dataset.scene]);
const vA = new THREE.Vector3(), vB = new THREE.Vector3();
function desired(t, outPos, outTgt, outShift) {
  const i = Math.min(keyList.length - 2, Math.floor(t)), f = t - i;
  const a = keyList[i], b = keyList[i + 1];
  const portrait = innerWidth < innerHeight * 0.95;
  outPos.copy(W(...a.pos)).lerp(W(...b.pos), f);
  outTgt.copy(W(...a.tgt)).lerp(W(...b.tgt), f);
  outPos.y += Math.sin(f * Math.PI) * 14;
  if (portrait) {
    const mk = (a.mk || 1) + ((b.mk || 1) - (a.mk || 1)) * f;
    const k = (1 + Math.min(0.9, (innerHeight / innerWidth - 0.95) * 0.75)) * mk;
    vA.subVectors(outPos, outTgt).multiplyScalar(k);
    outPos.copy(outTgt).add(vA);
    outShift.set(0, (a.msy + (b.msy - a.msy) * f));
  } else {
    outShift.set(a.sx + (b.sx - a.sx) * f, a.sy + (b.sy - a.sy) * f);
  }
}

// ---------- ciclo do dia (acompanha as seções) ----------
const SKY = [
  { top: '#4A92F2', hor: '#FFE0BF', bot: '#9CC4EE', sun: '#FFD5A0', sunI: 2.8, hemi: 1.0, el: 24, az: 28, glow: 1.4, night: 0 },
  { top: '#3C8AE4', hor: '#CBE9FA', bot: '#AFCBE6', sun: '#FFF4E4', sunI: 3.1, hemi: 1.05, el: 52, az: 40, glow: 0.7, night: 0 },
  { top: '#3784DE', hor: '#C4E4F8', bot: '#A9C6E3', sun: '#FFF1DC', sunI: 3.1, hemi: 1.05, el: 58, az: 70, glow: 0.7, night: 0 },
  { top: '#4C5CA6', hor: '#FFB27B', bot: '#B48CB0', sun: '#FFB873', sunI: 2.9, hemi: 0.95, el: 17, az: 50, glow: 1.8, night: 0.2 },
  { top: '#060B22', hor: '#262C66', bot: '#11163A', sun: '#A9BCFF', sunI: 1.1, hemi: 0.75, el: 40, az: -60, glow: 0.35, night: 1 }
].map((k) => ({ ...k, top: new THREE.Color(k.top), hor: new THREE.Color(k.hor), bot: new THREE.Color(k.bot), sun: new THREE.Color(k.sun) }));
const cTmp = new THREE.Color();
const NIGHT_FILL = new THREE.Color('#7083D6');
let night = 0, lastAudioNight = -1;
function setTimeOfDay(t) {
  const n = SKY.length - 1;
  const tt = Math.min(n, Math.max(0, (t / Math.max(1, keyList.length - 1)) * n));
  const i = Math.min(n - 1, Math.floor(tt)), f = tt - i;
  const a = SKY[i], b = SKY[i + 1], L = (x, y) => x + (y - x) * f;
  skyU.top.value.lerpColors(a.top, b.top, f);
  skyU.horizon.value.lerpColors(a.hor, b.hor, f);
  skyU.bottom.value.lerpColors(a.bot, b.bot, f);
  skyU.sunColor.value.lerpColors(a.sun, b.sun, f);
  skyU.sunGlow.value = L(a.glow, b.glow);
  scene.fog.color.copy(skyU.horizon.value);
  const el = THREE.MathUtils.degToRad(L(a.el, b.el)), az = THREE.MathUtils.degToRad(L(a.az, b.az));
  const dir = vB.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize();
  skyU.sunDir.value.copy(dir);
  sun.position.copy(dir).multiplyScalar(110);
  sun.color.copy(skyU.sunColor.value);
  sun.intensity = L(a.sunI, b.sunI);
  hemi.intensity = L(a.hemi, b.hemi);
  hemi.color.copy(cTmp.copy(skyU.top.value).lerp(skyU.horizon.value, 0.5)).lerp(NIGHT_FILL, night * 0.7);
  hemi.groundColor.setRGB(0.32, 0.26, 0.22).lerp(skyU.bottom.value, 0.3).multiplyScalar(1 - 0.5 * night);
  night = L(a.night, b.night);
  skyU.uNight.value = night;
  if (Math.abs(night - lastAudioNight) > 0.02) { lastAudioNight = night; audio.setNight(night); }
  starMat.opacity = smooth(0.35, 1, night);
  matOpaque.emissiveIntensity = 0.75 + night * 2.4;
  cloudMat.emissive.setRGB(1, 1, 1).lerp(skyU.horizon.value, night);
  cloudMat.emissiveIntensity = 0.32 + night * 0.2;
  cloudMat.color.setScalar(1 - night * 0.5);
  lampLights.forEach((l, k) => { l.intensity = smooth(0.15, 1, night) * (k === 3 ? 90 : 28); });
  beamMat.uniforms.uOpacity.value = smooth(0.3, 1, night) * 0.9;
  if (bloom) bloom.strength = 0.22 + night * 0.75;
  renderer.toneMappingExposure = 0.95 + night * 0.15;
}

// ---------- modo explorar ----------
let exploring = false;
let controls = null;
let tool = 'break';
let slot = 0;
const HOTBAR = [B.GRASS, B.STONE, B.PLANKS, B.LOG, B.BRICK, B.GLASS, B.LAMP, B.CRYSTAL, B.PINK];
const hotbar = $('#hotbar');
HOTBAR.forEach((id, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'slot';
  b.innerHTML = `<img alt="" src="${iconFor(id)}"><span class="slot__k">${i + 1}</span><span class="slot__n">${DEF[id].name}</span>`;
  b.setAttribute('aria-label', `Bloco: ${DEF[id].name}`);
  b.addEventListener('click', () => { selectSlot(i); setTool('place'); });
  hotbar.appendChild(b);
});
function selectSlot(i) {
  slot = i;
  hotbar.querySelectorAll('.slot').forEach((el, k) => el.classList.toggle('is-on', k === i));
}
function setTool(t) {
  tool = t;
  document.querySelectorAll('[data-tool]').forEach((el) => el.setAttribute('aria-pressed', String(el.dataset.tool === t)));
}
selectSlot(0);

// ---------- som (sintetizado: ver src/audio.js) ----------
const audio = createAudio();

// ---------- moradores, guia, cristais e galeria ----------
let padView = null; // ângulo da câmera durante o voo de um trampolim
const life = createLife({ world, parent: worldGroup, reduceMotion, lowEnd });
const player = createPlayer({
  world, parent: worldGroup, reduceMotion,
  onStep: (p) => { const id = world.get(Math.floor(p.x), Math.floor(p.y - 0.5), Math.floor(p.z)); audio.sfx('step', DEF[id].name); },
  onLand: (p, f) => { const x = Math.floor(p.x), y = Math.floor(p.y - 0.5), z = Math.floor(p.z), id = world.get(x, y, z); if (id) { burst(x, y + 1, z, id, Math.round(5 + f * 9)); audio.sfx('place', DEF[id].name); } },
  onJump: () => audio.fx('jump'),
  onPad: (p) => { padView = p.view ?? null; audio.fx('whoosh'); },
  onRespawn: () => toast('Você caiu da ilha e voltou para a praça.')
});
const hunt = createHunt({ world, parent: worldGroup, pads: player.pads, store, reduceMotion, lowEnd, onFound });
const gallery = createGallery({ world, parent: worldGroup, maxAniso: renderer.capabilities.getMaxAnisotropy() });
const guide = createGuide({ audio, onSpeak: () => player.wave(2.6) });
function paintHunt() {
  document.querySelectorAll('[data-gems]').forEach((el) => { el.textContent = `${hunt.count}/${hunt.total}`; });
  if (hunt.count === hunt.total) player.crown(); else player.uncrown();
}
function onFound(n, total) {
  paintHunt();
  audio.fx('gem');
  if (n < total) { toast(`Cristal ${n} de ${total}. ${hunt.hint()}`); return; }
  audio.fx('win');
  if (exploring) { setHour(keyList.length - 1); setWalk(false); } // abre a câmera para ver os fogos
  hunt.fireworks(12, () => audio.fx('boom'));
  player.wave(4);
  guide.say('final');
  setTimeout(() => { const d = $('#winDialog'); if (!d.open) d.showModal(); }, reduceMotion ? 300 : 6500);
}
paintHunt();
{
  const cfg = window.SITE_CONFIG || {}, a = $('#winShare');
  if (cfg.whatsapp) a.href = `https://wa.me/${cfg.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent('Olá, Cleiton! Achei os 5 cristais da sua ilha e quero conversar sobre um site.')}`;
  else a.hidden = true;
}
document.querySelectorAll('[data-close-win]').forEach((b) => b.addEventListener('click', () => $('#winDialog').close()));
$('#huntAgain').addEventListener('click', () => { hunt.reset(); paintHunt(); $('#winDialog').close(); toast(`Cristais escondidos de novo. ${hunt.hint()}`); });

// ---------- abertura: a ilha se monta com blocos voando de fora da tela ----------
let assembly = null;
const extras = [waterfall, beam, petalMesh, ...floaters, life.group, player.avatar.root, hunt.group, gallery.group];
if (!reduceMotion && scrollY < innerHeight * 0.4 && !location.hash.replace('#inicio', '')) {
  assembly = createAssembly({ world, map, materials: [matOpaque, matTrans, matPlant], parent: worldGroup, lowEnd });
  chunks.forEach((c) => { c.opaque.castShadow = false; });
  document.documentElement.classList.add('assembling'); // o texto da abertura espera a ilha começar a se formar
  extras.forEach((m) => { m.userData.wasVisible = m.visible; m.visible = false; });
}
function assemblyDone() {
  chunks.forEach((c) => { c.opaque.castShadow = true; });
  extras.forEach((m) => { m.visible = m.userData.wasVisible; });
  speakHere();
}
const camLocal = new THREE.Vector3();

setTool('break');
document.querySelectorAll('[data-tool]').forEach((el) => el.addEventListener('click', () => setTool(el.dataset.tool)));

const curPos = new THREE.Vector3(), curTgt = new THREE.Vector3(), curShift = new THREE.Vector2();
const wantPos = new THREE.Vector3(), wantTgt = new THREE.Vector3(), wantShift = new THREE.Vector2();
let lastT = 0;

function enterExplore() {
  if (exploring) return;
  if (assembly && !assembly.done) { assembly.finish(); assemblyDone(); }
  exploring = true;
  document.body.classList.add('exploring');
  document.documentElement.style.overflow = 'hidden';
  controls = new OrbitControls(camera, canvas);
  controls.target.copy(curTgt);
  guide.stop();
  setHour(lastT);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 8;
  controls.maxDistance = 160;
  controls.maxPolarAngle = Math.PI * 0.86;
  controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
  controls.update();
  $('#exploreUI').hidden = false;
  $('#exitExplore').focus({ preventScroll: true });
}
function exitExplore() {
  if (!exploring) return;
  setWalk(false, true);
  exploring = false;
  curPos.copy(camera.position);
  curTgt.copy(controls.target);
  controls.dispose();
  controls = null;
  document.body.classList.remove('exploring');
  document.documentElement.style.overflow = '';
  $('#exploreUI').hidden = true;
  selection.visible = false;
}
document.querySelectorAll('[data-explore]').forEach((el) => el.addEventListener('click', (e) => { e.preventDefault(); enterExplore(); }));
$('#exitExplore').addEventListener('click', exitExplore);

// ---------- caminhar pela ilha ----------
let walking = false, travel = null, camHeld = false, hour = 0, guideSpot = '';
const camWant = new THREE.Vector3(), headPos = new THREE.Vector3(), step3 = new THREE.Vector3();
const keys = new Set(), stick = { x: 0, y: 0 }, input = { x: 0, z: 0, run: false, jump: false };
let jumpHeld = false;
const hourEl = $('#hour');
function setHour(t) { hour = t; hourEl.value = String(t); }
hourEl.addEventListener('input', () => { hour = parseFloat(hourEl.value); });
function flyCam(pos, tgt, sec, then) { controls.enabled = false; travel = { t: 0, sec: reduceMotion ? 0.01 : sec, p0: camera.position.clone(), t0: controls.target.clone(), p1: pos, t1: tgt, then }; }
function setWalk(v, quiet) {
  if (v === walking) return;
  walking = v;
  document.body.classList.toggle('walking', v);
  document.querySelectorAll('[data-mode]').forEach((el) => el.setAttribute('aria-pressed', String((el.dataset.mode === 'walk') === v)));
  keys.clear(); stick.x = stick.y = 0; jumpHeld = false;
  lift = 0; camLen = 9; player.avatar.root.visible = true;
  if (camHeld) { camera.position.copy(camWant); camHeld = false; }
  player.control = v;
  guideSpot = '';
  if (v) {
    document.activeElement?.blur();
    headPos.copy(player.pos).add(OFF); headPos.y += 1.5;
    step3.subVectors(camera.position, headPos).setY(0).normalize().multiplyScalar(9);
    controls.minDistance = 0.1;
    flyCam(headPos.clone().add(step3).add(new THREE.Vector3(0, 4.5, 0)), headPos.clone(), 1.7, () => { controls.minDistance = 3; controls.maxDistance = 18; controls.enablePan = false; });
    guide.say('caminhar');
    if (!quiet && hunt.count < hunt.total) toast(`Ache os cristais. ${hunt.hint()}`);
  } else {
    controls.maxDistance = 160; controls.minDistance = 8; controls.enablePan = true; travel = null; controls.enabled = true;
    if (!quiet) { desired(0, wantPos, wantTgt, wantShift); flyCam(wantPos.clone(), wantTgt.clone(), 1.5); }
  }
}
document.querySelectorAll('[data-mode]').forEach((el) => el.addEventListener('click', () => setWalk(el.dataset.mode === 'walk')));
document.querySelectorAll('[data-walk]').forEach((el) => el.addEventListener('click', () => { enterExplore(); setWalk(true); }));
const MOVE = { KeyW: 1, KeyA: 1, KeyS: 1, KeyD: 1, ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1, Space: 1, ShiftLeft: 1, ShiftRight: 1 };
addEventListener('keydown', (e) => {
  if (!walking || !MOVE[e.code] || e.ctrlKey || e.metaKey || e.altKey || $('#winDialog').open || e.target.closest?.('input, button, a')) return;
  e.preventDefault(); keys.add(e.code);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); jumpHeld = false; stick.x = stick.y = 0; });
{
  const pad = $('#stick'), nub = pad.firstElementChild;
  let id = -1;
  const move = (e) => {
    const r = pad.getBoundingClientRect(), m = r.width / 2;
    let x = (e.clientX - r.left - m) / (m * 0.75), y = (e.clientY - r.top - m) / (m * 0.75);
    const l = Math.max(1, Math.hypot(x, y)); x /= l; y /= l;
    stick.x = x; stick.y = y; nub.style.transform = `translate(${x * m * 0.6}px, ${y * m * 0.6}px)`;
  };
  const end = (e) => { if (e.pointerId !== id) return; id = -1; stick.x = stick.y = 0; nub.style.transform = ''; };
  pad.addEventListener('pointerdown', (e) => { id = e.pointerId; pad.setPointerCapture(id); move(e); });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
  pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
  const j = $('#jumpBtn');
  j.addEventListener('pointerdown', (e) => { j.setPointerCapture(e.pointerId); jumpHeld = true; });
  for (const n of ['pointerup', 'pointercancel']) j.addEventListener(n, () => { jumpHeld = false; });
}
function readInput() {
  const has = (...k) => k.some((c) => keys.has(c));
  let r = (has('KeyD', 'ArrowRight') ? 1 : 0) - (has('KeyA', 'ArrowLeft') ? 1 : 0) + stick.x;
  let f = (has('KeyW', 'ArrowUp') ? 1 : 0) - (has('KeyS', 'ArrowDown') ? 1 : 0) - stick.y;
  const l = Math.max(1, Math.hypot(r, f)); r /= l; f /= l;
  const a = Math.atan2(controls.target.x - camera.position.x, controls.target.z - camera.position.z);
  input.x = Math.sin(a) * f - Math.cos(a) * r;
  input.z = Math.cos(a) * f + Math.sin(a) * r;
  input.run = has('ShiftLeft', 'ShiftRight') || Math.hypot(stick.x, stick.y) > 0.95;
  input.jump = keys.has('Space') || jumpHeld;
}
// distância livre até o primeiro bloco, saindo da cabeça do boneco na direção da câmera
function clearance(dir, len) {
  for (let s = 0.4; s < len; s += 0.2) {
    if (world.kind(Math.floor(controls.target.x - OFF.x + dir.x * s), Math.floor(controls.target.y - OFF.y + dir.y * s), Math.floor(controls.target.z - OFF.z + dir.z * s)) === 1) return Math.max(0.3, s - 0.35);
  }
  return len;
}
// com um bloco no caminho, a câmera sobe por cima dele; se não houver espaço, chega perto e vira primeira pessoa
let lift = 0, camLen = 9;
const liftDir = new THREE.Vector3();
function lifted(k) {
  const flat = Math.hypot(step3.x, step3.z) || 1e-3, el = Math.min(1.45, Math.atan2(step3.y, flat) + k);
  return liftDir.set(step3.x / flat * Math.cos(el), Math.sin(el), step3.z / flat * Math.cos(el));
}
function pullCamera(dt) {
  camWant.copy(camera.position); camHeld = true;
  step3.subVectors(camWant, controls.target);
  const len = step3.length();
  step3.divideScalar(len);
  let best = 0, bestLen = 0;
  for (const k of [0, 0.3, 0.6, 0.9, 1.2]) {
    const c = clearance(lifted(k), len);
    if (c > bestLen + 0.5) { best = k; bestLen = c; }
    if (c >= Math.min(len, 5)) break;
  }
  lift += (best - lift) * (1 - Math.exp(-dt * 6));
  const free = clearance(lifted(lift), len);
  camLen = free < camLen ? free : camLen + (free - camLen) * (1 - Math.exp(-dt * 5));
  camera.position.copy(controls.target).addScaledVector(liftDir, camLen);
  camera.lookAt(controls.target);
  player.avatar.root.visible = camLen > 1.5;
}
function updateExplore(dt) {
  if (camHeld) { camera.position.copy(camWant); camHeld = false; }
  if (travel) {
    travel.t = Math.min(1, travel.t + dt / travel.sec);
    const e = travel.t * travel.t * (3 - 2 * travel.t);
    camera.position.lerpVectors(travel.p0, travel.p1, e);
    controls.target.lerpVectors(travel.t0, travel.t1, e);
    camera.lookAt(controls.target);
    if (travel.t >= 1) { const then = travel.then; travel = null; controls.enabled = true; then?.(); }
    return;
  }
  if (walking) {
    readInput();
    headPos.copy(player.pos).add(OFF); headPos.y += 1.5;
    step3.subVectors(headPos, controls.target).multiplyScalar(1 - Math.exp(-dt * 11));
    controls.target.add(step3); camera.position.add(step3);
    if (player.flying && padView !== null) {
      step3.subVectors(camera.position, controls.target);
      let da = (padView - Math.atan2(step3.x, step3.z)) % (Math.PI * 2);
      if (da > Math.PI) da -= Math.PI * 2; if (da < -Math.PI) da += Math.PI * 2;
      camera.position.copy(controls.target).add(step3.applyAxisAngle(up, da * (1 - Math.exp(-dt * 3))));
    }
    hunt.near(player.pos);
  }
  controls.update();
  if (walking) pullCamera(dt);
}

// ---------- o guia em cada seção ----------
const SPOTS = { hero: [32.5, 25, 34.5], sobre: [22.5, 25, 33.5], projetos: [41.4, 26, 14.6], faco: [22.5, 25, 48.3], como: [44.5, 22, 23.8], contato: [40.5, 25, 47.5] };
function speakHere() { if (!exploring) guide.say(sections[Math.round(lastT)].dataset.scene); }
function updateGuide() {
  const i = Math.round(lastT), key = sections[i].dataset.scene;
  if (walking || key === guideSpot || Math.abs(lastT - i) > 0.35) return;
  player.goTo(SPOTS[key], !guideSpot);
  guideSpot = key;
  if (!exploring && (!assembly || assembly.done)) guide.say(key);
}

// ---------- a ilha é o menu: cada construção leva à sua seção ----------
const SHORT = { sobre: 'Sobre', projetos: 'Projetos', faco: 'Serviços', como: 'Como funciona', contato: 'Contato' };
const P = PLACES;
const ZONES = [
  { key: 'sobre', name: 'Cabana', box: [P.cabin.x0 - 1, P.cabin.z0 - 1, P.cabin.x1 + 1, P.cabin.z1 + 1, P.cabin.y], pin: [15.5, 36, 30.5] },
  { key: 'projetos', name: 'Galeria', box: [P.gallery.x0 - 1, P.gallery.z - 1, P.gallery.x1 + 1, P.gallery.z + 5, P.gallery.y], pin: [32.5, 32.5, 11.5] },
  { key: 'faco', name: 'Oficina', box: [P.workshop.x0 - 1, P.workshop.z0 - 1, P.workshop.x1 + 3, P.workshop.z1 + 2, P.workshop.y - 1], pin: [20.5, 32, 46.5] },
  { key: 'contato', name: 'Farol', box: [P.lighthouse.x - 2, P.lighthouse.z - 2, P.lighthouse.x + 2, P.lighthouse.z + 2, P.lighthouse.y + 1], pin: [43.5, 45.5, 44.5] },
  { key: 'como', name: 'Lago', pin: [49, 25.5, 30.5] }
];
const goSection = (key) => document.querySelector(`[data-scene="${key}"]`).scrollIntoView();
// construção sob o ponteiro (só fora do modo explorar e longe da própria seção, onde o clique continua quebrando blocos)
function zoneAt(h) {
  if (exploring) return null;
  const here = sections[Math.round(lastT)].dataset.scene;
  let z = null;
  if (h) z = ZONES.find((q) => q.box && h.x >= q.box[0] && h.z >= q.box[1] && h.x <= q.box[2] && h.z <= q.box[3] && h.y >= q.box[4]);
  if (!z) {
    // o lago: a água não é atingida pelo raio dos blocos, então testa o plano dela
    const o = ray.ray.origin, d = ray.ray.direction, t = (WATER_Y + 0.88 + OFF.y - o.y) / d.y;
    if (t > 0 && (!h || t < h.t) && world.kind(Math.floor(o.x + d.x * t - OFF.x), WATER_Y, Math.floor(o.z + d.z * t - OFF.z)) === 3) z = ZONES[4];
  }
  return z && z.key !== here ? z : null;
}
const pinsEl = $('#pins');
const pins = ZONES.map((z) => {
  const a = document.createElement('a');
  a.href = `#${z.key}`;
  a.innerHTML = '<b class="pixel"></b><span></span>';
  a.firstChild.textContent = z.name; a.lastChild.textContent = SHORT[z.key];
  pinsEl.appendChild(a);
  return { a, z, at: W(...z.pin) };
});
let pinsOn = false;
function updatePins(zone) {
  const on = !exploring && !dive && lastT < 0.3 && (!assembly || assembly.done);
  if (on !== pinsOn) { pinsOn = on; pinsEl.classList.toggle('is-on', on); }
  if (!on) return;
  camera.updateMatrixWorld();
  for (const p of pins) {
    vA.copy(p.at).project(camera);
    p.a.style.transform = `translate(${((vA.x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - vA.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%, -100%)`;
    p.a.classList.toggle('is-on', p.z === zone);
  }
}

// ---------- entrar num projeto: a câmera mergulha no quadro ----------
let dive = null;
function openSite(i) {
  const p = gallery.panels[i], href = p.site.href;
  if (p.site.client) { open(href, '_blank', 'noopener'); return; }
  if (href[0] === '#') { if (exploring) exitExplore(); document.querySelector(href).scrollIntoView(); return; }
  if (reduceMotion || !p.g.visible) { location.href = href; return; }
  if (dive) return;
  if (exploring) exitExplore();
  guide.stop(); audio.fx('whoosh');
  gallery.highlight(-1);
  dive = { t: 0, p0: curPos.clone(), t0: curTgt.clone(), at: p.base.clone().add(OFF), href };
  document.documentElement.classList.add('diving');
}
document.querySelectorAll('.card:not(.card--client)').forEach((card, i) => {
  card.addEventListener('pointerenter', () => gallery.highlight(i));
  card.addEventListener('pointerleave', () => gallery.highlight(-1));
  const a = card.querySelector('.btn-site');
  a.addEventListener('focus', () => gallery.highlight(i));
  a.addEventListener('blur', () => gallery.highlight(-1));
  a.addEventListener('click', (e) => {
    const s = gallery.panels[i]?.site;
    if (!s || a.getAttribute('href') !== s.href || s.href[0] === '#' || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault(); openSite(i);
  });
});
// voltar do projeto pelo botão do navegador
addEventListener('pageshow', (e) => { if (e.persisted) { dive = null; document.documentElement.classList.remove('diving'); } });

// ---------- foto ----------
$('#photoBtn').addEventListener('click', () => {
  const sel = selection.visible; selection.visible = false;
  if (composer) composer.render(); else renderer.render(scene, camera);
  selection.visible = sel;
  const cv = document.createElement('canvas'); cv.width = canvas.width; cv.height = canvas.height;
  const c = cv.getContext('2d'), u = Math.max(14, Math.round(Math.min(cv.width, cv.height) * 0.028));
  c.drawImage(canvas, 0, 0);
  c.font = `400 ${u}px Silkscreen, monospace`; c.fillStyle = '#fff'; c.shadowColor = 'rgba(8,14,40,.7)'; c.shadowBlur = u * 0.6;
  c.fillText('Ilha de Cleiton Vianna', u * 1.4, cv.height - u * 1.4);
  audio.fx('photo');
  document.body.classList.remove('flash'); void document.body.offsetWidth; document.body.classList.add('flash');
  cv.toBlob(async (blob) => {
    if (!blob) { toast('Não deu para salvar a foto neste navegador.'); return; }
    const file = new File([blob], 'minha-ilha.png', { type: 'image/png' });
    if (coarse && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; } catch (err) { if (err.name === 'AbortError') return; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast('Foto salva.');
  }, 'image/png');
});
$('#resetIsland').addEventListener('click', () => {
  world.generate();
  chunks.forEach(rebuild);
  gallery.check();
  store.set(SAVE, '[]');
  toast('A ilha voltou ao original.');
});
addEventListener('keydown', (e) => {
  if (!exploring || $('#winDialog').open) return;
  if (e.key === 'Escape') exitExplore();
  const n = parseInt(e.key, 10);
  if (n >= 1 && n <= HOTBAR.length) { selectSlot(n - 1); setTool('place'); }
  if (e.key === 'q' || e.key === 'Q') setTool('break');
  if (e.key === 'e' || e.key === 'E') setTool('place');
});

const soundBtn = $('#soundBtn');
function paintSound() {
  soundBtn.setAttribute('aria-pressed', String(audio.on));
  soundBtn.setAttribute('aria-label', audio.on ? 'Desligar o som da ilha' : 'Ligar o som da ilha');
  soundBtn.classList.toggle('is-on', audio.on);
}
paintSound();
soundBtn.addEventListener('click', () => { audio.setEnabled(!audio.on); if (audio.on) speakHere(); else guide.stop(); store.set('ilha-som', audio.on ? 'on' : 'off'); paintSound(); });
// quem já ligou o som antes: volta a tocar no primeiro toque/clique (o navegador exige um gesto)
if (store.get('ilha-som') === 'on') {
  const resume = (e) => { if (!soundBtn.contains(e.target) && !audio.on) { audio.setEnabled(true); paintSound(); } };
  addEventListener('pointerdown', resume, { once: true, capture: true });
}
const sfx = (kind, id) => audio.sfx(kind, DEF[id].name);

// ---------- apontar, quebrar e colocar ----------
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let pointerOnCanvas = false, pointerType = 'mouse';
let hit = null;
function pick(clientX, clientY) {
  ndc.set((clientX / innerWidth) * 2 - 1, -(clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const o = ray.ray.origin.clone().sub(OFF);
  return world.raycast(o, ray.ray.direction, 400);
}
let brokeOnce = false;
function act(clientX, clientY, mode) {
  const h = pick(clientX, clientY);
  const maxT = h ? h.t : 400;
  // cristais, moradores, guia e quadros vêm antes dos blocos
  const gem = hunt.gems.find((g) => { if (!g.visible || !hunt.visible) return false; const x = ray.intersectObject(g.children[0], false)[0]; return x && x.distance < maxT; });
  if (gem) { hunt.collect(gem.userData.i); return; }
  const animal = life.group.visible && life.poke(ray, maxT);
  if (animal) { audio.fx(animal); return; }
  if (!walking) {
    const me = ray.intersectObject(player.avatar.root, true)[0];
    if (me && me.distance < maxT) { player.wave(); audio.fx('jump'); if (exploring) setWalk(true); else toast('Entre em “Explorar” para caminhar comigo.'); return; }
  }
  const panel = gallery.group.visible ? gallery.hit(ray, maxT) : -1;
  if (panel >= 0) { openSite(panel); return; }
  const zone = zoneAt(h);
  if (zone) { goSection(zone.key); return; }
  if (!h) return;
  if (mode === 'break') {
    if (h.y <= 1) return;
    world.set(h.x, h.y, h.z, B.AIR);
    const above = world.get(h.x, h.y + 1, h.z);
    if (DEF[above].kind === 4) world.set(h.x, h.y + 1, h.z, B.AIR);
    rebuildAround(h.x, h.z);
    gallery.check(); saveIsland();
    burst(h.x, h.y, h.z, h.id);
    sfx('break', h.id);
    if (!exploring && !brokeOnce) { brokeOnce = true; toast('Bloco quebrado! Em “Explorar” você também constrói.'); }
  } else {
    const x = h.x + h.nx, y = h.y + h.ny, z = h.z + h.nz;
    if (x < 0 || z < 0 || y < 0 || x >= SX || z >= SZ || y >= SY) return;
    const k = DEF[world.get(x, y, z)].kind;
    if (k === 1 || k === 2 || (walking && player.overlaps(x, y, z))) return;
    const id = HOTBAR[slot];
    world.set(x, y, z, id);
    if (DEF[world.get(x, y + 1, z)].kind === 4 && DEF[id].kind === 1) world.set(x, y + 1, z, B.AIR);
    rebuildAround(x, z);
    gallery.check(); saveIsland();
    burst(x, y, z, id, 6);
    sfx('place', id);
  }
}
let down = null;
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now(), b: e.button }; });
canvas.addEventListener('pointerup', (e) => {
  if (!down) return;
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
  const quick = performance.now() - down.t < 450;
  if (moved < 7 && quick) {
    if (!exploring) { if (down.b === 0) act(e.clientX, e.clientY, 'break'); }
    else {
      const alt = down.b === 2;
      const mode = alt ? (tool === 'break' ? 'place' : 'break') : tool;
      act(e.clientX, e.clientY, mode);
    }
  }
  down = null;
});
canvas.addEventListener('contextmenu', (e) => { if (exploring) e.preventDefault(); });
const mouse = { x: 0, y: 0, sx: 0, sy: 0, cx: 0, cy: 0 };
addEventListener('pointermove', (e) => {
  pointerType = e.pointerType;
  pointerOnCanvas = e.target === canvas;
  mouse.cx = e.clientX; mouse.cy = e.clientY;
  if (e.pointerType === 'mouse') { mouse.x = (e.clientX / innerWidth) * 2 - 1; mouse.y = (e.clientY / innerHeight) * 2 - 1; }
}, { passive: true });
document.addEventListener('pointerleave', () => { pointerOnCanvas = false; });

// ---------- tamanho ----------
function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1 ? 46 : 38;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight, false);
  if (composer) { composer.setPixelRatio(pixelRatio); composer.setSize(innerWidth, innerHeight); }
  measure();
}
addEventListener('resize', resize);
resize();

// ---------- desempenho: reduz a resolução se o aparelho estiver lento ----------
let perfT = 0, perfN = 0, perfChecks = 0;
function perf(dt) {
  perfT += dt; perfN++;
  if (perfT < 2.5) return;
  const fps = perfN / perfT;
  perfT = 0; perfN = 0; perfChecks++;
  if (fps < 42 && perfChecks > 1) {
    if (composer && pixelRatio <= 1.25) { composer.dispose(); composer = null; bloom = null; }
    else if (pixelRatio > 1) { pixelRatio = Math.max(1, pixelRatio - 0.25); renderer.setPixelRatio(pixelRatio); resize(); }
  }
}

// ---------- quadro a quadro ----------
measure();
lastT = scrollT();
desired(lastT, curPos, curTgt, curShift);
let lastNow = performance.now();
let elapsed = 0;
const tipEl = $('#tip');
let tipText = '';
let tod = lastT, hoverPanel = -1, hoverZone = null;
const lookTmp = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);

function applyShift(s) {
  if (Math.abs(s.x) < 0.001 && Math.abs(s.y) < 0.001) { if (camera.view && camera.view.enabled) camera.clearViewOffset(); return; }
  camera.setViewOffset(innerWidth, innerHeight, -s.x * innerWidth, -s.y * innerHeight, innerWidth, innerHeight);
}

function frame() {
  const now = performance.now();
  const dt = Math.min(0.05, (now - lastNow) / 1000);
  lastNow = now;
  elapsed += dt;
  timeU.value = elapsed;

  if (!exploring) lastT = scrollT();
  if (exploring) tod += (hour - tod) * (1 - Math.exp(-dt * 3)); else tod += (lastT - tod) * (1 - Math.exp(-dt * 8));
  setTimeOfDay(tod);
  updateGuide();

  if (!exploring) {
    desired(lastT, wantPos, wantTgt, wantShift);
    // balanço suave na abertura e paralaxe do mouse
    const heroW = 1 - Math.min(1, lastT);
    if (!reduceMotion) {
      const ang = Math.sin(elapsed * 0.07) * 0.22 * heroW;
      lookTmp.subVectors(wantPos, wantTgt).applyAxisAngle(up, ang);
      wantPos.copy(wantTgt).add(lookTmp);
      mouse.sx += (mouse.x - mouse.sx) * Math.min(1, dt * 2.5);
      mouse.sy += (mouse.y - mouse.sy) * Math.min(1, dt * 2.5);
      right.subVectors(wantTgt, wantPos).cross(up).normalize();
      wantPos.addScaledVector(right, mouse.sx * 3.2).addScaledVector(up, -mouse.sy * 2);
    }
    const k = reduceMotion ? 1 : 1 - Math.exp(-dt * 3.2);
    curPos.lerp(wantPos, k);
    curTgt.lerp(wantTgt, k);
    curShift.lerp(wantShift, k);
    if (dive) {
      dive.t += dt / 0.95;
      const e = Math.min(1, dive.t) ** 2;
      curPos.lerpVectors(dive.p0, vA.copy(dive.at).add(vB.set(0, 0, 2.2)), e);
      curTgt.lerpVectors(dive.t0, dive.at, Math.min(1, e * 2.2));
      curShift.multiplyScalar(1 - Math.min(1, e * 1.6));
      if (dive.t >= 1 && dive.href) { const href = dive.href; dive.href = null; location.href = href; }
    }
    camera.position.copy(curPos);
    camera.lookAt(curTgt);
  } else {
    updateExplore(dt);
    curShift.lerp(wantShift.set(0, 0), 1 - Math.exp(-dt * 4));
  }
  applyShift(curShift);
  if (assembly && !assembly.done && assembly.update(now, camLocal.copy(camera.position).sub(OFF))) assemblyDone();
  sky.position.copy(camera.position);
  stars.position.copy(camera.position);
  sun.target.position.set(0, 0, 0);

  // bloco sob o cursor
  if (pointerOnCanvas && pointerType === 'mouse' && !down) {
    hit = pick(mouse.cx, mouse.cy);
    const over = gallery.group.visible ? gallery.hit(ray, hit ? hit.t : 400) : -1;
    if (over !== hoverPanel) { hoverPanel = over; gallery.highlight(over); }
    hoverZone = over < 0 ? zoneAt(hit) : null;
    if (over >= 0 || hoverZone) { selection.visible = false; canvas.style.cursor = 'pointer'; }
    else if (hit) {
      const tx = exploring && tool === 'place' ? hit.x + hit.nx : hit.x;
      const ty = exploring && tool === 'place' ? hit.y + hit.ny : hit.y;
      const tz = exploring && tool === 'place' ? hit.z + hit.nz : hit.z;
      selection.position.copy(W(tx + 0.5, ty + 0.5, tz + 0.5));
      selection.visible = true;
      canvas.style.cursor = 'pointer';
    } else { selection.visible = false; canvas.style.cursor = exploring ? 'grab' : ''; }
  } else { selection.visible = false; hoverZone = null; if (hoverPanel >= 0) { hoverPanel = -1; gallery.highlight(-1); } }

  if (!assembly || assembly.done) {
    player.update(dt, elapsed, input, vA.copy(camera.position).sub(OFF));
    life.update(dt, elapsed, night, renderer.domElement.height / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / 2);
    hunt.update(dt, elapsed);
    gallery.update(dt, night);
  }
  updatePins(hoverZone);
  const tip = hoverPanel >= 0 ? `Abrir ${gallery.panels[hoverPanel].site.name}` : hoverZone && !pinsOn ? `${hoverZone.name}: ${SHORT[hoverZone.key]}` : '';
  if (tip !== tipText) { tipText = tip; if (tip) tipEl.textContent = tip; tipEl.classList.toggle('is-on', !!tip); }
  if (tip) tipEl.style.transform = `translate(${mouse.cx + 16}px, ${mouse.cy + 18}px)`;
  // nuvens
  for (const c of clouds) {
    c.position.x += c.userData.speed * dt;
    if (c.position.x > 200) c.position.x = -200;
  }
  // cachoeira
  wfTex.offset.y += dt * 1.8;
  // farol
  beam.rotation.y += dt * 0.5;
  // blocos flutuantes
  floaters.forEach((m, i) => {
    m.rotation.y += dt * (0.6 + i * 0.1);
    m.rotation.x = Math.sin(elapsed * 0.8 + i) * 0.25;
    m.position.y = m.userData.baseY + Math.sin(elapsed * 1.6 + i * 1.3) * 0.12;
  });
  // pétalas
  if (!reduceMotion) {
    petals.forEach((p, i) => {
      p.life += dt;
      if (p.life > p.max) spawnPetal(p, false);
      p.pos.y -= p.vy * dt;
      p.pos.x += (Math.sin(elapsed * 1.3 + p.ph) * 0.5 + 0.35) * dt;
      p.pos.z += Math.cos(elapsed * 1.1 + p.ph) * 0.35 * dt;
      dummy.position.copy(p.pos);
      dummy.rotation.set(elapsed * 2 + p.ph, elapsed * 1.4 + p.ph, 0);
      const s = Math.min(1, p.life * 2, (p.max - p.life) * 2);
      dummy.scale.setScalar(Math.max(0.001, s));
      dummy.updateMatrix();
      petalMesh.setMatrixAt(i, dummy.matrix);
    });
    petalMesh.instanceMatrix.needsUpdate = true;
  }
  // partículas
  let any = false;
  parts.forEach((p, i) => {
    if (p.life <= 0) return;
    any = true;
    p.life -= dt;
    p.vel.y -= 14 * dt;
    p.pos.addScaledVector(p.vel, dt);
    dummy.position.copy(p.pos);
    dummy.rotation.set(p.life * 6, p.life * 4, 0);
    dummy.scale.setScalar(p.life > 0 ? Math.min(1, p.life * 2.5) : 0);
    dummy.updateMatrix();
    partMesh.setMatrixAt(i, dummy.matrix);
  });
  if (any) partMesh.instanceMatrix.needsUpdate = true;

  if (composer) composer.render(); else renderer.render(scene, camera);
  perf(dt);
}

// primeira imagem, depois some o carregamento
setTimeOfDay(lastT);
camera.position.copy(curPos);
camera.lookAt(curTgt);
renderer.setAnimationLoop(frame);
requestAnimationFrame(() => requestAnimationFrame(() => {
  document.documentElement.classList.add('ready');
  assembly?.start(performance.now() + 150);
  scramble('.hero .eyebrow.pixel', { delay: assembly ? 1500 : 300, duration: 1000 });
  gallery.load();
  setTimeout(() => $('#loader')?.remove(), 900);
}));
addEventListener('load', measure);
document.fonts?.ready.then(measure);

// pausa quando a aba não está visível
document.addEventListener('visibilitychange', () => renderer.setAnimationLoop(document.hidden ? null : frame));


// ajuda para testes: abra o site com ?debug
if (new URLSearchParams(location.search).has('debug')) window.ilha = { player, hunt, gallery, life, world, camera, keys, setHour, openSite, get fps() { return perfN / Math.max(0.01, perfT); }, info: renderer.info };
