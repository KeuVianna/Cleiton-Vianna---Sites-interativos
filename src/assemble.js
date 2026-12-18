// Abertura: a ilha é montada bloco por bloco. Cada bloco visível chega voando de fora da tela
// (do lado da câmera) e encaixa no lugar, de baixo para cima. Tudo roda na placa de vídeo:
// os blocos voadores são um único InstancedMesh e os pedaços da ilha só "aparecem" quando
// o bloco correspondente chega, então nada é recalculado no processador a cada quadro.
import * as THREE from 'three';
import { DEF, SX, SY, SZ } from './world.js';
import { tileUV } from './textures.js';

const FLY = 1.15; // segundos de voo de cada bloco

export function createAssembly({ world, map, materials, parent, lowEnd }) {
  // altura mínima e máxima da ilha
  let y0 = SY, y1 = 0;
  const d = world.data;
  for (let y = 0; y < SY; y++) for (let i = 0; i < SX * SZ; i++) if (d[i + y * SX * SZ]) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }

  const U = {
    uBuild: { value: -1 }, uY0: { value: y0 }, uY1: { value: y1 },
    uSpan: { value: 2.4 }, uJit: { value: 0.7 }, uFly: { value: FLY },
    uCam: { value: new THREE.Vector3() }
  };
  const total = U.uSpan.value + U.uJit.value + FLY;
  const GLSL = `uniform float uBuild, uY0, uY1, uSpan, uJit, uFly;
float bDelay(vec3 b) {
  float h = fract(sin(dot(b, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  return uSpan * clamp((b.y - uY0) / max(1.0, uY1 - uY0), 0.0, 1.0) + h * uJit;
}
`;

  // 1) os pedaços da ilha escondem cada bloco até ele chegar
  materials.forEach((m) => {
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      if (prev) prev(sh, r);
      Object.assign(sh.uniforms, U);
      sh.vertexShader = 'attribute vec3 blk;\n' + GLSL + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        if (uBuild < bDelay(blk) + uFly) transformed = vec3(0.0, -1e4, 0.0);`);
    };
    m.customProgramCacheKey = () => 'assemble' + (prev ? prev.toString() : '');
    m.needsUpdate = true;
  });

  // 2) os blocos voadores: só os que têm alguma face à mostra
  const solid = (x, y, z) => DEF[world.get(x, y, z)].kind === 1;
  const list = [];
  for (let y = 0; y < SY; y++) for (let z = 0; z < SZ; z++) for (let x = 0; x < SX; x++) {
    const id = d[x + z * SX + y * SX * SZ];
    if (!id) continue;
    const k = DEF[id].kind;
    if (k !== 1 && k !== 2) continue;
    const top = !solid(x, y + 1, z);
    const side = !solid(x + 1, y, z) || !solid(x - 1, y, z) || !solid(x, y, z + 1) || !solid(x, y, z - 1) || !solid(x, y - 1, z);
    if (top || (side && !lowEnd)) list.push(x, y, z, id);
  }
  const n = list.length / 4;
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const aBlk = new Float32Array(n * 3), aTop = new Float32Array(n * 4), aSide = new Float32Array(n * 4), aRnd = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const [x, y, z, id] = list.slice(i * 4, i * 4 + 4);
    aBlk.set([x, y, z], i * 3);
    aTop.set(tileUV(DEF[id].tiles[0]), i * 4);
    aSide.set(tileUV(DEF[id].tiles[1]), i * 4);
    aRnd.set([Math.random(), Math.random(), Math.random()], i * 3);
  }
  geo.setAttribute('aBlk', new THREE.InstancedBufferAttribute(aBlk, 3));
  geo.setAttribute('aTop', new THREE.InstancedBufferAttribute(aTop, 4));
  geo.setAttribute('aSide', new THREE.InstancedBufferAttribute(aSide, 4));
  geo.setAttribute('aRnd', new THREE.InstancedBufferAttribute(aRnd, 3));

  const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.93, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = `attribute vec3 aBlk, aRnd; attribute vec4 aTop, aSide; uniform vec3 uCam;
${GLSL}
vec3 rotA(vec3 p, vec3 k, float a) { return p * cos(a) + cross(k, p) * sin(a) + k * dot(k, p) * (1.0 - cos(a)); }
` + sh.vertexShader
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        vec4 tl = normal.y > 0.5 ? aTop : aSide;
        vMapUv = vec2(mix(tl.x, tl.z, uv.x), mix(tl.y, tl.w, uv.y));`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        float ft = (uBuild - bDelay(aBlk)) / uFly;
        float fe = 1.0 - pow(1.0 - clamp(ft, 0.0, 1.0), 3.0);
        vec3 fk = normalize(vec3(aRnd.z - 0.5, 0.8, aRnd.x - 0.5));
        float fa = (1.0 - fe) * (3.0 + aRnd.y * 7.0);
        objectNormal = rotA(objectNormal, fk, fa);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 ctr = aBlk + 0.5;
        if (ft < 0.0 || ft >= 1.0) transformed = vec3(0.0, -1e4, 0.0);
        else {
          vec3 dir = normalize(uCam - ctr);
          vec3 from = dir * mix(30.0, 75.0, aRnd.x) + (aRnd - 0.5) * vec3(70.0, 36.0, 70.0) + vec3(0.0, 14.0, 0.0);
          transformed = rotA(position, fk, fa) * mix(0.55, 1.0, fe) + ctr + from * (1.0 - fe);
        }`);
  };
  const cubes = new THREE.InstancedMesh(geo, mat, n);
  cubes.frustumCulled = false;
  parent.add(cubes);

  let t0 = -1, done = false;
  return {
    count: n,
    duration: total,
    // começa a contagem (chamar quando a tela de carregamento sai)
    start(now) { t0 = now; },
    // devolve true no quadro em que a montagem termina
    update(now, camLocal) {
      if (done) return false;
      U.uCam.value.copy(camLocal);
      U.uBuild.value = t0 < 0 ? -1 : (now - t0) / 1000;
      if (U.uBuild.value < total) return false;
      this.finish();
      return true;
    },
    finish() {
      if (done) return;
      done = true;
      U.uBuild.value = 1e4;
      parent.remove(cubes);
      geo.dispose(); mat.dispose(); cubes.dispose();
    },
    get done() { return done; }
  };
}
