// Texturas em pixel art geradas por código (nenhuma imagem externa).
// Cada bloco usa "tiles" de 16x16 px num atlas. Cada tile fica numa célula de 32x32
// com 8 px de borda repetida em volta, para o mipmap não misturar tiles vizinhos.
import * as THREE from 'three';

export const TS = 16;
export const CELL = 32;
export const COLS = 8;
export const ROWS = 5;
export const ATLAS_W = COLS * CELL;
export const ATLAS_H = ROWS * CELL;

export const T = {
  GRASS_TOP: 0, GRASS_SIDE: 1, DIRT: 2, STONE: 3, SAND: 4, LOG_SIDE: 5, LOG_TOP: 6, LEAVES: 7,
  PINK: 8, PLANKS: 9, GLASS: 10, LAMP: 11, WATER: 12, BRICK: 13, CRYSTAL: 14, WHITE: 15,
  DEEP: 16, GOLD: 17, SCR1: 18, SCR2: 19, SCR3: 20, SCR4: 21, ROOF: 22, PATH_TOP: 23,
  TALLGRASS: 24, FLOWER_R: 25, FLOWER_Y: 26, FLOWER_W: 27, FLOWER_B: 28, STONEBRICK: 29, ORE: 30,
  PATH_SIDE: 31, WATERFALL: 32
};

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

// Cada pintor devolve { c: [r,g,b,a] (16*16), e: [r,g,b] emissivo ou null }
function painter(seed, fn) {
  const rnd = mulberry32(seed);
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const px = new Array(TS * TS);
  const em = new Array(TS * TS).fill(null);
  for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
    const r = fn(x, y, rnd, pick);
    px[y * TS + x] = r.length === 4 ? r : [...r, 255];
  }
  return { px, em };
}
const P = (arr) => arr.map(hex);

const GREENS = P(['#5DAE45', '#6CBF4F', '#7ACB5A', '#57A63F', '#66B84A']);
const DIRTS = P(['#8A5A3B', '#7A4E33', '#9B6845', '#83553A']);
const STONES = P(['#8E9196', '#868A8F', '#9A9EA3', '#80848A']);

function makeTiles() {
  const tiles = [];
  // 0 grama (topo)
  tiles[T.GRASS_TOP] = painter(11, (x, y, r, pick) => (r() < 0.07 ? hex('#8FD86A') : pick(GREENS)));
  // 1 grama (lado)
  const edge = Array.from({ length: TS }, (_, i) => 3 + ((i * 7 + 3) % 5 === 0 ? 2 : (i * 5) % 3 === 0 ? 1 : 0));
  tiles[T.GRASS_SIDE] = painter(12, (x, y, r, pick) => (y < edge[x] ? pick(GREENS) : y === edge[x] && r() < 0.5 ? hex('#4E8F38') : pick(DIRTS)));
  // 2 terra
  tiles[T.DIRT] = painter(13, (x, y, r, pick) => (r() < 0.06 ? hex('#6B432C') : pick(DIRTS)));
  // 3 pedra
  tiles[T.STONE] = painter(14, (x, y, r, pick) => {
    const crack = ((x * 3 + y * 5) % 11 === 0 && r() < 0.6) || r() < 0.04;
    return crack ? hex('#6E7175') : pick(STONES);
  });
  // 4 areia
  tiles[T.SAND] = painter(15, (x, y, r, pick) => pick(P(['#E8D9A8', '#DCCB97', '#F0E3B6', '#E2D3A0'])));
  // 5 tronco (lado)
  tiles[T.LOG_SIDE] = painter(16, (x, y, r, pick) => {
    const stripe = (x + (y % 5 === 0 ? 1 : 0)) % 4 === 0;
    return stripe ? hex('#4F3620') : pick(P(['#6B4A2E', '#5E4128', '#73513A']));
  });
  // 6 tronco (topo)
  tiles[T.LOG_TOP] = painter(17, (x, y, r, pick) => {
    const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
    if (d > 6.5) return pick(P(['#5E4128', '#4F3620']));
    return Math.floor(d) % 2 ? hex('#B98D5C') : hex('#A57B4D');
  });
  // 7 folhas
  tiles[T.LEAVES] = painter(18, (x, y, r, pick) => (r() < 0.12 ? hex('#2C6B2A') : pick(P(['#3F8F3A', '#4CA244', '#367F33', '#5BB352']))));
  // 8 folhas cor-de-rosa (cerejeira)
  tiles[T.PINK] = painter(19, (x, y, r, pick) => (r() < 0.1 ? hex('#D97BA3') : pick(P(['#F4A6C6', '#F7B9D2', '#EC98BB', '#FBCFE0']))));
  // 9 tábuas
  tiles[T.PLANKS] = painter(20, (x, y, r, pick) => {
    const row = Math.floor(y / 4);
    if (y % 4 === 3) return hex('#7E5530');
    if (x === (row * 5 + 3) % 16) return hex('#86603A');
    const base = P(['#C08A55', '#B47F4C', '#C99460', '#BB8551'])[row];
    return r() < 0.15 ? hex('#AE7A47') : base;
  });
  // 10 vidro
  tiles[T.GLASS] = painter(21, (x, y) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return [...hex('#E8F4FA'), 235];
    if ((x === y + 3 && x < 9) || (x === y + 4 && x < 8)) return [255, 255, 255, 160];
    return [...hex('#BFE6F7'), 46];
  });
  // 11 lâmpada
  tiles[T.LAMP] = painter(22, (x, y, r, pick) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return hex('#7A4A1E');
    if (x % 5 === 0 || y % 5 === 0) return hex('#C98A2E');
    return pick(P(['#FFD27A', '#FFC15A', '#FFE4A3']));
  });
  // 12 água
  tiles[T.WATER] = painter(23, (x, y, r, pick) => [...pick(P(['#3B8EDB', '#4699E3', '#3483CF', '#5AA8EA'])), 200]);
  // 13 tijolo
  tiles[T.BRICK] = painter(24, (x, y, r, pick) => {
    const row = Math.floor(y / 4);
    const off = row % 2 ? 4 : 0;
    if (y % 4 === 3 || (x + off) % 8 === 7) return hex('#D8CFC4');
    return pick(P(['#B5543A', '#A84B33', '#BF5E43']));
  });
  // 14 cristal (cor da marca)
  tiles[T.CRYSTAL] = painter(25, (x, y, r, pick) => {
    if ((x + y) % 6 === 0 || (x - y + 16) % 7 === 0) return hex('#B5ECFF');
    if (x === 0 || y === 0 || x === 15 || y === 15) return hex('#1C86C4');
    return pick(P(['#38BDF8', '#5FD0FF', '#2AAEEA']));
  });
  // 15 concreto claro
  tiles[T.WHITE] = painter(26, (x, y, r, pick) => (r() < 0.05 ? hex('#D9D9D2') : pick(P(['#F2F2EC', '#ECECE5', '#F6F6F1']))));
  // 16 pedra funda (embaixo da ilha)
  tiles[T.DEEP] = painter(27, (x, y, r, pick) => (r() < 0.08 ? hex('#343844') : pick(P(['#4A4E5A', '#555A66', '#454956']))));
  // 17 ouro
  tiles[T.GOLD] = painter(28, (x, y, r, pick) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return hex('#C9932A');
    if ((x === 2 || y === 2) && x < 8 && y < 8) return hex('#FFF4C2');
    return pick(P(['#F5C542', '#F0B92E', '#FAD566']));
  });
  // 18-21 telas da galeria
  const screen = (seed, a, b, accent) => painter(seed, (x, y) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return hex('#10141F');
    if (y === 2 && x > 1 && x < 14) return hex('#FFFFFF');
    if (y === 4 && x > 1 && x < 9) return hex('#E6F2FF');
    if (y >= 10 && y <= 12 && x >= 2 && x <= 6) return hex(accent);
    const t = (x + y) / 30;
    const A = hex(a), B2 = hex(b);
    return A.map((v, i) => Math.round(v + (B2[i] - v) * t));
  });
  tiles[T.SCR1] = screen(29, '#1D4ED8', '#38BDF8', '#FFD27A');
  tiles[T.SCR2] = screen(30, '#7C3AED', '#F472B6', '#5FD0FF');
  tiles[T.SCR3] = screen(31, '#EA580C', '#FACC15', '#FFFFFF');
  tiles[T.SCR4] = screen(32, '#047857', '#34D399', '#F472B6');
  // 22 telhado
  tiles[T.ROOF] = painter(33, (x, y, r, pick) => {
    const row = Math.floor(y / 4);
    const off = row % 2 ? 2 : 0;
    if (y % 4 === 3) return hex('#6E2B22');
    if ((x + off) % 4 === 0) return hex('#8C3A2C');
    return pick(P(['#B4503B', '#A9483A', '#BD5A43']));
  });
  // 23 caminho (topo)
  tiles[T.PATH_TOP] = painter(34, (x, y, r, pick) => pick(P(['#C2A170', '#B6966A', '#CDAE7E', '#A98A5E'])));
  // 24-28 plantas (recortes com transparência)
  const stem = (x, y) => (x === 7 || x === 8) && y >= 7;
  tiles[T.TALLGRASS] = painter(35, (x, y, r) => {
    const hgt = [9, 4, 11, 6, 2, 8, 12, 5, 3, 10, 7, 4, 11, 6, 9, 13][x];
    if (y >= hgt && (x % 2 === 0 || y > hgt + 2) && x > 0 && x < 15) return y - hgt < 3 ? hex('#8FD86A') : hex('#5DAE45');
    return [0, 0, 0, 0];
  });
  const flower = (seed, petal, center) => painter(seed, (x, y) => {
    const dx = x - 7.5, dy = y - 5;
    const d = Math.hypot(dx, dy);
    if (d < 1.3) return hex(center);
    if (d < 3.4 && (Math.abs(dx) < 1 || Math.abs(dy) < 1 || d < 2.6)) return hex(petal);
    if (stem(x, y)) return hex('#4E9A3A');
    if ((x === 5 || x === 10) && y === 11) return hex('#5DAE45');
    return [0, 0, 0, 0];
  });
  tiles[T.FLOWER_R] = flower(36, '#E5484D', '#FFD27A');
  tiles[T.FLOWER_Y] = flower(37, '#FACC15', '#F97316');
  tiles[T.FLOWER_W] = flower(38, '#F8FAFC', '#FACC15');
  tiles[T.FLOWER_B] = flower(39, '#60A5FA', '#F8FAFC');
  // 29 tijolo de pedra
  tiles[T.STONEBRICK] = painter(40, (x, y, r, pick) => {
    const row = Math.floor(y / 8);
    const off = row % 2 ? 4 : 0;
    if (y % 8 === 7 || (x + off) % 8 === 7) return hex('#6A6D72');
    if (y % 8 === 0 || (x + off) % 8 === 0) return hex('#B2B5BA');
    return pick(STONES);
  });
  // 30 pedra com cristais
  tiles[T.ORE] = painter(41, (x, y, r, pick) => {
    const spots = [[3, 4], [4, 4], [3, 5], [11, 9], [12, 9], [12, 10], [6, 12], [7, 12]];
    if (spots.some(([a, b]) => a === x && b === y)) return hex('#5FD0FF');
    return pick(STONES);
  });
  // 31 caminho (lado) = terra com borda clara
  tiles[T.PATH_SIDE] = painter(42, (x, y, r, pick) => (y < 2 ? pick(P(['#C2A170', '#B6966A'])) : pick(DIRTS)));
  // 32 cachoeira (listras)
  tiles[T.WATERFALL] = painter(43, (x, y, r, pick) => {
    const s = (x * 7 + y * 3) % 9 === 0 || (x * 3 + y) % 13 === 0;
    return [...(s ? hex('#D6F0FF') : pick(P(['#4FA3EC', '#5AB0F2', '#3E95E0']))), 215];
  });

  // emissivos
  const em = (t, fn) => { tiles[t].em = tiles[t].px.map((c, i) => fn(c, i % TS, Math.floor(i / TS))); };
  em(T.LAMP, (c, x, y) => (x === 0 || y === 0 || x === 15 || y === 15 ? [40, 20, 5] : c.slice(0, 3)));
  em(T.CRYSTAL, (c) => c.slice(0, 3).map((v) => v * 0.55));
  em(T.ORE, (c, x, y) => (c[0] === 95 && c[1] === 208 ? [95, 208, 255] : [0, 0, 0]));
  for (const s of [T.SCR1, T.SCR2, T.SCR3, T.SCR4]) em(s, (c) => c.slice(0, 3).map((v) => v * 0.85));
  em(T.GOLD, (c) => c.slice(0, 3).map((v) => v * 0.12));
  return tiles;
}

export const tiles = makeTiles();

function drawAtlas(emissive) {
  const cv = document.createElement('canvas');
  cv.width = ATLAS_W; cv.height = ATLAS_H;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(ATLAS_W, ATLAS_H);
  tiles.forEach((tile, t) => {
    const ox = (t % COLS) * CELL, oy = Math.floor(t / COLS) * CELL;
    for (let py = 0; py < CELL; py++) for (let pxx = 0; pxx < CELL; pxx++) {
      const sx = (((pxx - 8) % TS) + TS) % TS, sy = (((py - 8) % TS) + TS) % TS;
      const i = sy * TS + sx;
      const o = ((oy + py) * ATLAS_W + ox + pxx) * 4;
      if (emissive) {
        const e = tile.em ? tile.em[i] : null;
        img.data[o] = e ? e[0] : 0; img.data[o + 1] = e ? e[1] : 0; img.data[o + 2] = e ? e[2] : 0; img.data[o + 3] = 255;
      } else {
        const c = tile.px[i];
        img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = c[3];
      }
    }
  });
  ctx.putImageData(img, 0, 0);
  return cv;
}

function toTexture(cv, maxAniso) {
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  tex.anisotropy = maxAniso;
  tex.generateMipmaps = true;
  return tex;
}

export function makeAtlasTextures(maxAniso = 4) {
  return { map: toTexture(drawAtlas(false), maxAniso), emissiveMap: toTexture(drawAtlas(true), maxAniso) };
}

// [u0, vBottom, u1, vTop] do tile (sem a borda)
export function tileUV(t) {
  const col = t % COLS, row = Math.floor(t / COLS);
  const u0 = (col * CELL + 8) / ATLAS_W, u1 = (col * CELL + 8 + TS) / ATLAS_W;
  const vTop = 1 - (row * CELL + 8) / ATLAS_H, vBot = 1 - (row * CELL + 8 + TS) / ATLAS_H;
  return [u0, vBot, u1, vTop];
}

export function tileAverage(t) {
  const px = tiles[t].px;
  let r = 0, g = 0, b = 0, n = 0;
  for (const c of px) if (c[3] > 100) { r += c[0]; g += c[1]; b += c[2]; n++; }
  return n ? [r / n / 255, g / n / 255, b / n / 255] : [1, 1, 1];
}

function tileCanvas(t) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = TS;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(TS, TS);
  tiles[t].px.forEach((c, i) => img.data.set(c, i * 4));
  ctx.putImageData(img, 0, 0);
  return cv;
}

// Ícone isométrico de um bloco (para a barra de blocos e os ícones do site)
export function blockIcon(top, side, size = 64) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const s = size / 34;
  const cx = size / 2, y0 = size * 0.03;
  const tc = tileCanvas(top), sc = tileCanvas(side);
  const face = (img, a, b, c, d, e, f, shade) => {
    ctx.setTransform(a, b, c, d, e, f);
    ctx.drawImage(img, 0, 0);
    if (shade) { ctx.fillStyle = `rgba(10,14,30,${shade})`; ctx.fillRect(0, 0, TS, TS); }
  };
  face(tc, s, s * 0.5, -s, s * 0.5, cx, y0, 0);
  face(sc, s, s * 0.5, 0, s, cx - 16 * s, y0 + 8 * s, 0.18);
  face(sc, s, -s * 0.5, 0, s, cx, y0 + 16 * s, 0.36);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return cv.toDataURL();
}

export function waterfallTexture() {
  const tex = new THREE.CanvasTexture(tileCanvas(T.WATERFALL));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}
