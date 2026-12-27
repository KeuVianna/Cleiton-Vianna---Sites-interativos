// O mundo em blocos: dados, geração da ilha, construções e a malha (com oclusão de ambiente por vértice).
import * as THREE from 'three';
import { T, tileUV } from './textures.js';

export const SX = 64, SY = 48, SZ = 64, CHUNK = 16;
export const CX = 32, CZ = 32, BASE = 24, WATER_Y = 23;

export const B = {
  AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, SAND: 4, LOG: 5, LEAVES: 6, PINK: 7, PLANKS: 8, GLASS: 9,
  LAMP: 10, WATER: 11, BRICK: 12, CRYSTAL: 13, WHITE: 14, DEEP: 15, GOLD: 16, SCR1: 17, SCR2: 18,
  SCR3: 19, SCR4: 20, ROOF: 21, PATH: 22, STONEBRICK: 23, ORE: 24, TALLGRASS: 25, FLOWER_R: 26,
  FLOWER_Y: 27, FLOWER_W: 28, FLOWER_B: 29
};

// kind: 0 ar, 1 sólido, 2 vidro, 3 água, 4 planta
export const DEF = [];
function def(id, name, kind, top, side = top, bottom = side) { DEF[id] = { id, name, kind, tiles: [top, side, bottom] }; }
def(B.AIR, 'ar', 0, 0);
def(B.GRASS, 'Grama', 1, T.GRASS_TOP, T.GRASS_SIDE, T.DIRT);
def(B.DIRT, 'Terra', 1, T.DIRT);
def(B.STONE, 'Pedra', 1, T.STONE);
def(B.SAND, 'Areia', 1, T.SAND);
def(B.LOG, 'Tronco', 1, T.LOG_TOP, T.LOG_SIDE, T.LOG_TOP);
def(B.LEAVES, 'Folhas', 1, T.LEAVES);
def(B.PINK, 'Cerejeira', 1, T.PINK);
def(B.PLANKS, 'Tábuas', 1, T.PLANKS);
def(B.GLASS, 'Vidro', 2, T.GLASS);
def(B.LAMP, 'Lâmpada', 1, T.LAMP);
def(B.WATER, 'Água', 3, T.WATER);
def(B.BRICK, 'Tijolo', 1, T.BRICK);
def(B.CRYSTAL, 'Cristal', 1, T.CRYSTAL);
def(B.WHITE, 'Concreto', 1, T.WHITE);
def(B.DEEP, 'Pedra funda', 1, T.DEEP);
def(B.GOLD, 'Ouro', 1, T.GOLD);
def(B.SCR1, 'Tela', 1, T.SCR1);
def(B.SCR2, 'Tela', 1, T.SCR2);
def(B.SCR3, 'Tela', 1, T.SCR3);
def(B.SCR4, 'Tela', 1, T.SCR4);
def(B.ROOF, 'Telhado', 1, T.ROOF);
def(B.PATH, 'Caminho', 1, T.PATH_TOP, T.PATH_SIDE, T.DIRT);
def(B.STONEBRICK, 'Pedra lavrada', 1, T.STONEBRICK);
def(B.ORE, 'Pedra com cristal', 1, T.ORE);
def(B.TALLGRASS, 'Capim', 4, T.TALLGRASS);
def(B.FLOWER_R, 'Flor', 4, T.FLOWER_R);
def(B.FLOWER_Y, 'Flor', 4, T.FLOWER_Y);
def(B.FLOWER_W, 'Flor', 4, T.FLOWER_W);
def(B.FLOWER_B, 'Flor', 4, T.FLOWER_B);

const kindOf = new Uint8Array(256);
DEF.forEach((d) => { kindOf[d.id] = d.kind; });

// ---------- ruído ----------
function hash2(ix, iz, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
function vnoise(x, z, seed) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, seed), b = hash2(ix + 1, iz, seed), c = hash2(ix, iz + 1, seed), d = hash2(ix + 1, iz + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, z, seed, oct = 4) {
  let s = 0, amp = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { s += amp * vnoise(x * f, z * f, seed + i * 17); n += amp; amp *= 0.5; f *= 2; }
  return s / n;
}
function rng(seed) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- lugares da ilha (em coordenadas de bloco) ----------
export const PLACES = {
  plaza: { x: 32, y: 25, z: 32 },
  cabin: { x0: 11, x1: 19, z0: 27, z1: 33, y: 25 },
  gallery: { x0: 23, x1: 41, z: 11, y: 25 },
  workshop: { x0: 16, x1: 24, z0: 43, z1: 49, y: 24 },
  lighthouse: { x: 43, z: 44, y: 24, top: 40 },
  lake: { x: 46, z: 30, r: 5 }
};
export const PEDESTALS = [18, 20, 22, 24].map((x) => ({ x, z: 46 }));

// terrenos para os prédios dos clientes (canto x, z)
export const LOTS = [{ x: 30, z: 41 }, { x: 24, z: 19 }, { x: 35, z: 19 }];

export class World {
  constructor(seed = 7, clients = []) {
    this.clients = clients.slice(0, LOTS.length);
    this.seed = seed;
    this.data = new Uint8Array(SX * SY * SZ);
    this.waterfall = null;
    this.pinkLeaves = [];
  }
  idx(x, y, z) { return x + z * SX + y * SX * SZ; }
  get(x, y, z) {
    if (x < 0 || y < 0 || z < 0 || x >= SX || y >= SY || z >= SZ) return 0;
    return this.data[x + z * SX + y * SX * SZ];
  }
  set(x, y, z, id) {
    if (x < 0 || y < 0 || z < 0 || x >= SX || y >= SY || z >= SZ) return;
    this.data[x + z * SX + y * SX * SZ] = id;
  }
  kind(x, y, z) { return kindOf[this.get(x, y, z)]; }
  topY(x, z) { for (let y = SY - 1; y >= 0; y--) { const k = this.kind(x, y, z); if (k === 1 || k === 3) return y; } return -1; }

  generate() {
    this.data.fill(0);
    this.pinkLeaves = [];
    const seed = this.seed;
    const H = new Int16Array(SX * SZ).fill(-1);
    const BOT = new Int16Array(SX * SZ);
    const LAKE = new Uint8Array(SX * SZ);
    const at = (x, z) => x + z * SX;

    // ilha principal
    for (let z = 0; z < SZ; z++) for (let x = 0; x < SX; x++) {
      const dx = x + 0.5 - CX, dz = z + 0.5 - CZ;
      const d = Math.hypot(dx, dz), ang = Math.atan2(dz, dx);
      const edge = 25.5 + (fbm(Math.cos(ang) * 1.7 + 5, Math.sin(ang) * 1.7 + 5, seed + 3) - 0.5) * 8;
      if (d > edge) continue;
      const r = d / edge;
      const hill = (fbm(x * 0.06, z * 0.06, seed) - 0.5) * 2;
      let h = BASE + Math.round(hill * 7 * (1 - r * 0.4));
      if (r > 0.84) h -= Math.round((r - 0.84) * 14);
      H[at(x, z)] = h;
      const thick = 3 + Math.pow(1 - r, 1.15) * 21 + (fbm(x * 0.17, z * 0.17, seed + 9) - 0.5) * 8;
      BOT[at(x, z)] = Math.max(1, h - Math.round(thick));
    }

    // ilhotas flutuantes nos cantos
    const islets = [[8, 30, 9, 4.2], [57, 19, 13, 3.4], [9, 17, 56, 3.6], [56, 33, 55, 2.6]];
    const isletCols = [];
    for (const [ix, iy, iz, ir] of islets) for (let z = iz - 6; z <= iz + 6; z++) for (let x = ix - 6; x <= ix + 6; x++) {
      if (x < 0 || z < 0 || x >= SX || z >= SZ) continue;
      const d = Math.hypot(x + 0.5 - ix, z + 0.5 - iz) + (hash2(x, z, seed + 5) - 0.5) * 0.9;
      if (d > ir) continue;
      const r = d / ir;
      H[at(x, z)] = iy + (r < 0.4 ? 1 : 0);
      BOT[at(x, z)] = Math.max(1, iy - Math.round(2 + Math.pow(1 - r, 1.3) * ir * 2.2));
      isletCols.push([x, z]);
    }

    // lago e canal até a borda (a cachoeira cai dali)
    const L = PLACES.lake;
    for (let z = 0; z < SZ; z++) for (let x = 0; x < SX; x++) {
      if (H[at(x, z)] < 0) continue;
      const d = Math.hypot(x + 0.5 - L.x, z + 0.5 - L.z) + (fbm(x * 0.3, z * 0.3, seed + 21) - 0.5) * 2.2;
      if (d < L.r) { LAKE[at(x, z)] = 1; H[at(x, z)] = WATER_Y - (d < L.r * 0.55 ? 3 : 2); }
      else if (d < L.r + 2.6) H[at(x, z)] = Math.max(H[at(x, z)], WATER_Y + (d > L.r + 1.2 ? 1 : 0));
    }
    let edgeX = L.x;
    for (let x = L.x; x < SX; x++) {
      if (H[at(x, 29)] < 0 || H[at(x, 30)] < 0) break;
      edgeX = x;
      for (const z of [29, 30]) { LAKE[at(x, z)] = 1; H[at(x, z)] = Math.min(H[at(x, z)], WATER_Y - 1); }
      for (const z of [28, 31]) if (H[at(x, z)] >= 0) H[at(x, z)] = Math.max(H[at(x, z)], WATER_Y);
    }
    this.waterfall = { x: edgeX + 1, z0: 29, z1: 31, top: WATER_Y + 0.88 };

    // terrenos planos para as construções
    const flat = (x0, z0, x1, z1, level, margin = 2) => {
      for (let z = z0 - margin; z <= z1 + margin; z++) for (let x = x0 - margin; x <= x1 + margin; x++) {
        const i = at(x, z);
        if (x < 0 || z < 0 || x >= SX || z >= SZ || LAKE[i]) continue;
        const inside = x >= x0 && x <= x1 && z >= z0 && z <= z1;
        if (H[i] < 0) { if (!inside) continue; BOT[i] = level - 6; }
        H[i] = inside ? level : Math.round((H[i] + level) / 2);
      }
    };
    const C = PLACES.cabin, G = PLACES.gallery, W = PLACES.workshop, LH = PLACES.lighthouse;
    flat(27, 28, 37, 36, PLACES.plaza.y - 1);
    flat(C.x0 - 1, C.z0 - 1, C.x1 + 2, C.z1 + 1, C.y);
    flat(G.x0 - 1, G.z - 1, G.x1 + 1, G.z + 5, G.y);
    flat(W.x0 - 1, W.z0 - 1, W.x1 + 2, W.z1 + 1, W.y);
    flat(LH.x - 4, LH.z - 4, LH.x + 4, LH.z + 4, LH.y);

    // preencher as colunas
    const R = rng(seed + 100);
    for (let z = 0; z < SZ; z++) for (let x = 0; x < SX; x++) {
      const i = at(x, z), h = H[i];
      if (h < 0) continue;
      const lake = LAKE[i];
      const nearWater = !lake && h <= WATER_Y + 1 && Math.hypot(x + 0.5 - L.x, z + 0.5 - L.z) < L.r + 3;
      const beach = lake || nearWater || (x >= L.x && (z === 28 || z === 31) && h <= WATER_Y + 1);
      for (let y = BOT[i]; y <= h; y++) {
        let id;
        if (y === h) id = beach ? B.SAND : B.GRASS;
        else if (y > h - 3) id = beach ? B.SAND : B.DIRT;
        else if (y - BOT[i] < 2 + Math.floor(hash2(x, z, seed + 77) * 3)) id = B.DEEP;
        else id = R() < 0.035 ? B.ORE : B.STONE;
        this.set(x, y, z, id);
      }
      if (lake) for (let y = h + 1; y <= WATER_Y; y++) this.set(x, y, z, B.WATER);
    }

    // praça central com o "CV" em cristal
    const p = PLACES.plaza;
    for (let z = 27; z <= 37; z++) for (let x = 26; x <= 38; x++) {
      const d = Math.hypot(x + 0.5 - p.x, z + 0.5 - (p.z + 0.5));
      if (d < 5.6) this.set(x, p.y - 1, z, d > 4.6 ? B.STONEBRICK : B.WHITE);
    }
    const C_ = ['.###', '#...', '#...', '#...', '.###'];
    const V_ = ['#...#', '#...#', '.#.#.', '.#.#.', '..#..'];
    const letter = (rows, x0) => rows.forEach((row, ri) => [...row].forEach((ch, ci) => {
      if (ch === '#') this.set(x0 + ci, p.y + 4 - ri, 30, B.CRYSTAL);
    }));
    for (let x = 27; x <= 37; x++) this.set(x, p.y - 1, 30, B.GOLD);
    letter(C_, 27); letter(V_, 33);

    // caminhos da praça até cada lugar
    const path = (ax, az, bx, bz) => {
      const n = Math.ceil(Math.hypot(bx - ax, bz - az));
      for (let s = 0; s <= n; s++) {
        const t = s / n;
        const x = Math.round(ax + (bx - ax) * t), z = Math.round(az + (bz - az) * t);
        for (const [ox, oz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
          const y = this.topY(x + ox, z + oz);
          if (y > 0 && this.get(x + ox, y, z + oz) === B.GRASS) this.set(x + ox, y, z + oz, B.PATH);
        }
      }
    };
    path(27, 33, C.x1 + 1, 30);
    path(31, 27, 31, G.z + 3);
    path(28, 37, 21, W.z0 - 1);
    path(36, 36, LH.x - 2, LH.z - 2);

    this.buildCabin(); this.buildGallery(); this.buildWorkshop(); this.buildLighthouse();
    this.plantTrees(R, H, LAKE);

    // árvores e flores nas ilhotas
    for (const [ix, iy, iz] of islets.slice(0, 3)) this.tree(Math.floor(ix), iy + 1 + 1, Math.floor(iz), ix === 8 ? 'pink' : 'oak', R);

    // plantas
    for (let z = 0; z < SZ; z++) for (let x = 0; x < SX; x++) {
      const y = this.topY(x, z);
      if (y < 0 || this.get(x, y, z) !== B.GRASS || this.get(x, y + 1, z) !== B.AIR) continue;
      const r = R();
      if (r < 0.13) this.set(x, y + 1, z, B.TALLGRASS);
      else if (r < 0.19) this.set(x, y + 1, z, [B.FLOWER_R, B.FLOWER_Y, B.FLOWER_W, B.FLOWER_B][Math.floor(R() * 4)]);
    }
    this.shops = this.clients.map((c, i) => this.buildShop(LOTS[i], B[c.cor] || B.BRICK));
  }

  // lojinha de 5x4 com vitrine, toldo e luz; entra depois de tudo pronto para não mudar o resto da ilha
  buildShop({ x: x0, z: z0 }, wall) {
    const x1 = x0 + 4, z1 = z0 + 3;
    // tira por inteiro as árvores que encostam no terreno
    for (let z = z0 - 4; z <= z1 + 5; z++) for (let x = x0 - 4; x <= x1 + 4; x++) for (let y = BASE; y < 40; y++) {
      const id = this.get(x, y, z);
      if (id === B.LOG || id === B.LEAVES || id === B.PINK) this.set(x, y, z, B.AIR);
    }
    let y = 0;
    for (let z = z0; z <= z1 + 1; z++) for (let x = x0; x <= x1; x++) y = Math.max(y, this.topY(x, z));
    for (let z = z0; z <= z1 + 1; z++) for (let x = x0; x <= x1; x++) {
      for (let yy = this.topY(x, z) + 1; yy < y; yy++) this.set(x, yy, z, B.STONE);
      this.set(x, y, z, z > z1 ? B.PATH : B.STONEBRICK);
      for (let yy = y + 1; yy <= y + 7; yy++) this.set(x, yy, z, B.AIR);
      if (z > z1) continue;
      const side = x === x0 || x === x1 || z === z0 || z === z1;
      for (let yy = y + 1; yy <= y + 5; yy++) if (side) this.set(x, yy, z, wall);
      this.set(x, y + 6, z, side ? B.STONEBRICK : B.ROOF);
    }
    this.set(x0, y + 7, z1, B.LAMP); this.set(x1, y + 7, z1, B.LAMP);
    return { x: x0 + 2.5, y: y + 1, z: z1 + 1 };
  }

  buildCabin() {
    const { x0, x1, z0, z1, y } = PLACES.cabin;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      this.set(x, y, z, B.PLANKS);
      for (let yy = y + 1; yy < y + 10; yy++) this.set(x, yy, z, B.AIR);
    }
    for (let yy = y + 1; yy <= y + 4; yy++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const edgeX = x === x0 || x === x1, edgeZ = z === z0 || z === z1;
      if (!edgeX && !edgeZ) continue;
      this.set(x, yy, z, edgeX && edgeZ ? B.LOG : yy === y + 1 ? B.STONEBRICK : B.PLANKS);
    }
    const mid = Math.round((z0 + z1) / 2);
    for (let yy = y + 2; yy <= y + 3; yy++) {
      for (let x = x0 + 3; x <= x1 - 3; x++) { this.set(x, yy, z0, B.GLASS); this.set(x, yy, z1, B.GLASS); }
      for (let z = mid - 1; z <= mid + 1; z++) this.set(x0, yy, z, B.GLASS);
    }
    this.set(x1, y + 1, mid, B.AIR); this.set(x1, y + 2, mid, B.AIR);
    this.set(x1, y + 3, mid, B.PLANKS);
    for (let k = 0; k <= 3; k++) {
      const yy = y + 5 + k;
      for (let z = z0 - 1 + k; z <= z1 + 1 - k; z++) for (let x = x0 - 1; x <= x1 + 1; x++) {
        if (z === z0 - 1 + k || z === z1 + 1 - k || k === 3) this.set(x, yy, z, B.ROOF);
        else if (x === x0 || x === x1) this.set(x, yy, z, B.PLANKS);
      }
    }
    for (let yy = y + 5; yy <= y + 10; yy++) this.set(x1 - 2, yy, z0 + 2, B.BRICK);
    for (const z of [mid - 2, mid + 2]) {
      this.set(x1 + 1, y + 1, z, B.LOG); this.set(x1 + 1, y + 2, z, B.LOG); this.set(x1 + 1, y + 3, z, B.LAMP);
    }
    this.set(x0 + 2, y + 1, z0 + 2, B.LAMP);
  }

  buildGallery() {
    const { x0, x1, z, y } = PLACES.gallery;
    for (let zz = z - 1; zz <= z + 5; zz++) for (let x = x0 - 1; x <= x1 + 1; x++) {
      this.set(x, y, zz, zz === z - 1 || zz === z + 5 || x === x0 - 1 || x === x1 + 1 ? B.STONEBRICK : B.WHITE);
      for (let yy = y + 1; yy < y + 9; yy++) this.set(x, yy, zz, B.AIR);
    }
    const screens = [B.SCR1, B.SCR2, B.SCR3, B.SCR4];
    for (let i = 0; i < 4; i++) {
      const fx = x0 + i * 5;
      for (let yy = y + 1; yy <= y + 5; yy++) for (let x = fx; x <= fx + 3; x++) {
        const border = x === fx || x === fx + 3 || yy === y + 1 || yy === y + 5;
        this.set(x, yy, z, border ? (yy === y + 1 ? B.STONEBRICK : B.LOG) : screens[i]);
      }
      if (i < 3) { this.set(fx + 4, y + 1, z + 1, B.LOG); this.set(fx + 4, y + 2, z + 1, B.LAMP); }
    }
  }

  buildWorkshop() {
    const { x0, x1, z0, z1, y } = PLACES.workshop;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1 + 1; x++) {
      this.set(x, y, z, x === x0 || x === x1 + 1 || z === z0 || z === z1 ? B.STONEBRICK : B.PLANKS);
      for (let yy = y + 1; yy < y + 9; yy++) this.set(x, yy, z, B.AIR);
    }
    for (const [x, z] of [[x0, z0], [x1 + 1, z0], [x0, z1], [x1 + 1, z1]]) for (let yy = y + 1; yy <= y + 4; yy++) this.set(x, yy, z, B.LOG);
    for (let x = x0; x <= x1 + 1; x++) { this.set(x, y + 5, z0, B.LOG); this.set(x, y + 5, z1, B.LOG); }
    for (let z = z0; z <= z1; z++) { this.set(x0, y + 5, z, B.LOG); this.set(x1 + 1, y + 5, z, B.LOG); }
    for (let x = x0 + 2; x <= x1 - 1; x += 3) for (let z = z0 + 1; z < z1; z++) this.set(x, y + 5, z, B.LOG);
    // folhas cor-de-rosa sobre a pérgola
    const R = rng(this.seed + 5);
    for (let z = z0 - 1; z <= z1 + 1; z++) for (let x = x0 - 1; x <= x1 + 2; x++) {
      const edge = z <= z0 || z >= z1 || x <= x0 || x >= x1 + 1;
      if (edge && (z <= z0 - 1 || z >= z1 + 1 || x <= x0 - 1 || x >= x1 + 2) && R() < 0.5) { this.set(x, y + 6, z, B.PINK); this.pinkLeaves.push([x, y + 6, z]); }
    }
    for (const p of PEDESTALS) this.set(p.x, y + 1, p.z, B.WHITE);
    this.set(x0 + 1, y + 1, z1 - 1, B.LAMP);
  }

  buildLighthouse() {
    const { x, z, y, top } = PLACES.lighthouse;
    for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) for (let yy = y + 1; yy < SY; yy++) this.set(x + dx, yy, z + dz, B.AIR);
    for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) if (Math.abs(dx) + Math.abs(dz) <= 4) this.set(x + dx, y, z + dz, B.STONEBRICK);
    for (let yy = y + 1; yy < top - 1; yy++) {
      const rad = yy < y + 5 ? 2 : 1.6;
      for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
        if (Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
        if (rad < 2 && (Math.abs(dx) === 2 || Math.abs(dz) === 2) && Math.abs(dx) + Math.abs(dz) > 2) continue;
        this.set(x + dx, yy, z + dz, Math.floor((yy - y - 1) / 2) % 2 ? B.BRICK : B.WHITE);
      }
    }
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) if (Math.abs(dx) + Math.abs(dz) <= 3) this.set(x + dx, top - 1, z + dz, B.STONEBRICK);
    for (let yy = top; yy <= top + 1; yy++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      this.set(x + dx, yy, z + dz, dx === 0 && dz === 0 ? B.LAMP : Math.abs(dx) === 1 && Math.abs(dz) === 1 ? B.WHITE : B.GLASS);
    }
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) this.set(x + dx, top + 2, z + dz, B.ROOF);
    this.set(x, top + 3, z, B.GOLD);
  }

  tree(x, y, z, type, R) {
    const trunk = type === 'pink' ? 5 + Math.floor(R() * 2) : 4 + Math.floor(R() * 2);
    for (let i = 0; i < trunk; i++) this.set(x, y + i, z, B.LOG);
    const topY = y + trunk;
    const leaf = type === 'pink' ? B.PINK : B.LEAVES;
    const layers = type === 'pink' ? [[-2, 2.4], [-1, 3.2], [0, 2.9], [1, 1.9]] : [[-2, 2.2], [-1, 2.4], [0, 1.6], [1, 1.1]];
    for (const [dy, rad] of layers) {
      const rr = Math.ceil(rad);
      for (let dz = -rr; dz <= rr; dz++) for (let dx = -rr; dx <= rr; dx++) {
        const d = Math.hypot(dx, dz);
        if (d > rad || (d > rad - 0.7 && R() < 0.35)) continue;
        const px = x + dx, py = topY + dy, pz = z + dz;
        if (this.get(px, py, pz) === B.AIR || kindOf[this.get(px, py, pz)] === 4) {
          this.set(px, py, pz, leaf);
          if (leaf === B.PINK && dy <= -1) this.pinkLeaves.push([px, py, pz]);
        }
      }
    }
  }

  plantTrees(R, H, LAKE) {
    const C = PLACES.cabin, G = PLACES.gallery, W = PLACES.workshop, LH = PLACES.lighthouse, L = PLACES.lake;
    const blocked = [
      [C.x0 - 3, C.z0 - 3, C.x1 + 4, C.z1 + 3], [G.x0 - 4, G.z - 3, G.x1 + 4, G.z + 11],
      [W.x0 - 3, W.z0 - 3, W.x1 + 4, W.z1 + 3], [LH.x - 5, LH.z - 5, LH.x + 5, LH.z + 5], [25, 26, 39, 38]
    ];
    const trees = [];
    for (let tries = 0; tries < 500 && trees.length < 20; tries++) {
      const x = 6 + Math.floor(R() * (SX - 12)), z = 6 + Math.floor(R() * (SZ - 12));
      const d = Math.hypot(x + 0.5 - CX, z + 0.5 - CZ);
      if (d > 21) continue;
      if (blocked.some(([a, b, c, e]) => x >= a && x <= c && z >= b && z <= e)) continue;
      if (Math.hypot(x - L.x, z - L.z) < L.r + 3 || (x > L.x && z > 26 && z < 34)) continue;
      if (trees.some(([tx, tz]) => Math.hypot(tx - x, tz - z) < 5.5)) continue;
      const y = this.topY(x, z);
      if (y < 0 || this.get(x, y, z) !== B.GRASS) continue;
      trees.push([x, z]);
      this.tree(x, y + 1, z, R() < 0.38 ? 'pink' : 'oak', R);
    }
  }

  // Raio de visão em blocos (DDA). Devolve o bloco atingido e a face.
  raycast(origin, dir, maxDist = 260) {
    let x = Math.floor(origin.x), y = Math.floor(origin.y), z = Math.floor(origin.z);
    const sx = Math.sign(dir.x), sy = Math.sign(dir.y), sz = Math.sign(dir.z);
    const tdx = sx ? Math.abs(1 / dir.x) : Infinity, tdy = sy ? Math.abs(1 / dir.y) : Infinity, tdz = sz ? Math.abs(1 / dir.z) : Infinity;
    let tmx = sx ? (sx > 0 ? x + 1 - origin.x : origin.x - x) * tdx : Infinity;
    let tmy = sy ? (sy > 0 ? y + 1 - origin.y : origin.y - y) * tdy : Infinity;
    let tmz = sz ? (sz > 0 ? z + 1 - origin.z : origin.z - z) * tdz : Infinity;
    let nx = 0, ny = 0, nz = 0, t = 0;
    while (t < maxDist) {
      const k = kindOf[this.get(x, y, z)];
      if (k === 1 || k === 2 || k === 4) return { x, y, z, nx, ny, nz, id: this.get(x, y, z), t };
      if (tmx < tmy && tmx < tmz) { x += sx; t = tmx; tmx += tdx; nx = -sx; ny = 0; nz = 0; }
      else if (tmy < tmz) { y += sy; t = tmy; tmy += tdy; nx = 0; ny = -sy; nz = 0; }
      else { z += sz; t = tmz; tmz += tdz; nx = 0; ny = 0; nz = -sz; }
    }
    return null;
  }
}

// ---------- malha ----------
// faces: +x, -x, +y, -y, +z, -z; cantos em ordem (baixo-esq, baixo-dir, cima-dir, cima-esq) vistos de fora
const FACES = [
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], t: 1 },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], t: 1 },
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], t: 0 },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], t: 2 },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], t: 1 },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], t: 1 }
];
const AO = [0.42, 0.62, 0.8, 1];
const FACE_SHADE = [0.86, 0.86, 1, 0.62, 0.93, 0.93];

class Buf {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.s = []; this.k = []; this.i = []; this.v = 0; }
  geometry(sway = false) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (sway) g.setAttribute('sway', new THREE.Float32BufferAttribute(this.s, 1));
    // coordenada do bloco de cada vértice (usada na animação de montagem da ilha)
    g.setAttribute('blk', new THREE.Float32BufferAttribute(this.k, 3));
    g.setIndex(this.i);
    g.computeBoundingSphere();
    return g;
  }
}

export function buildChunk(world, cx, cz) {
  const opaque = new Buf(), trans = new Buf(), plants = new Buf();
  const x0 = cx * CHUNK, z0 = cz * CHUNK;
  const solid = (x, y, z) => kindOf[world.get(x, y, z)] === 1;
  for (let y = 0; y < SY; y++) for (let z = z0; z < z0 + CHUNK; z++) for (let x = x0; x < x0 + CHUNK; x++) {
    const id = world.data[x + z * SX + y * SX * SZ];
    if (!id) continue;
    const def = DEF[id], kind = def.kind;
    if (kind === 4) { addPlant(plants, x, y, z, def.tiles[0], id === B.TALLGRASS ? 0.95 : 0.9, world); continue; }
    const buf = kind === 1 ? opaque : trans;
    const waterTop = kind === 3 && world.get(x, y + 1, z) !== B.WATER;
    for (let f = 0; f < 6; f++) {
      const F = FACES[f];
      const nx = x + F.n[0], ny = y + F.n[1], nz = z + F.n[2];
      const nid = world.get(nx, ny, nz), nk = kindOf[nid];
      if (kind === 1 && nk === 1) continue;
      if (kind === 2 && (nk === 1 || nid === id)) continue;
      if (kind === 3 && (nk === 1 || nk === 2 || nid === id)) continue;
      const [u0, v0, u1, v1] = tileUV(def.tiles[F.t]);
      const uvs = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
      // eixos tangentes para a oclusão
      const ax = F.n[0] ? [1, 2] : F.n[1] ? [0, 2] : [0, 1];
      const ao = [];
      for (let k = 0; k < 4; k++) {
        const c = F.c[k];
        let a = 3;
        if (kind === 1) {
          const d = [0, 0, 0], e = [0, 0, 0];
          d[ax[0]] = c[ax[0]] ? 1 : -1;
          e[ax[1]] = c[ax[1]] ? 1 : -1;
          const s1 = solid(nx + d[0], ny + d[1], nz + d[2]) ? 1 : 0;
          const s2 = solid(nx + e[0], ny + e[1], nz + e[2]) ? 1 : 0;
          const cc = solid(nx + d[0] + e[0], ny + d[1] + e[1], nz + d[2] + e[2]) ? 1 : 0;
          a = s1 && s2 ? 0 : 3 - (s1 + s2 + cc);
        }
        ao.push(a);
      }
      const v = buf.v;
      for (let k = 0; k < 4; k++) {
        const c = F.c[k];
        let py = y + c[1];
        if (waterTop && c[1] === 1) py -= 0.12;
        buf.p.push(x + c[0], py, z + c[2]);
        buf.k.push(x, y, z);
        buf.n.push(F.n[0], F.n[1], F.n[2]);
        buf.u.push(uvs[k][0], uvs[k][1]);
        const b = AO[ao[k]] * FACE_SHADE[f];
        buf.c.push(b, b, b);
      }
      if (ao[0] + ao[2] < ao[1] + ao[3]) buf.i.push(v + 1, v + 2, v + 3, v + 1, v + 3, v);
      else buf.i.push(v, v + 1, v + 2, v, v + 2, v + 3);
      buf.v += 4;
    }
  }
  return { opaque: opaque.geometry(), trans: trans.geometry(), plants: plants.geometry(true) };
}

function addPlant(buf, x, y, z, tile, h, world) {
  const [u0, v0, u1, v1] = tileUV(tile);
  const j = (hash2(x, z, 3) - 0.5) * 0.25;
  const quads = [[[0.15 + j, 0.15], [0.85 + j, 0.85]], [[0.15 + j, 0.85], [0.85 + j, 0.15]]];
  const shade = world.get(x, y + 1, z) ? 0.7 : 1;
  for (const [[ax, az], [bx, bz]] of quads) {
    const v = buf.v;
    const pts = [[ax, 0, az], [bx, 0, bz], [bx, h, bz], [ax, h, az]];
    const uvs = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    pts.forEach((p, k) => {
      buf.p.push(x + p[0], y + p[1], z + p[2]);
      buf.k.push(x, y, z);
      buf.n.push(0, 1, 0);
      buf.u.push(uvs[k][0], uvs[k][1]);
      const b = (p[1] ? 1 : 0.7) * shade;
      buf.c.push(b, b, b);
      buf.s.push(p[1] ? 1 : 0);
    });
    buf.i.push(v, v + 1, v + 2, v, v + 2, v + 3);
    buf.v += 4;
  }
}
