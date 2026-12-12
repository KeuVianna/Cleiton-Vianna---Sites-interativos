// Gera as camadas da cidade (SVG) em assets/city/.
// Uso:  node tools/gerar-cidade.mjs
// Para trocar por imagens suas, basta substituir os arquivos de assets/city/
// (mesmos nomes) por PNG/WebP/SVG e ajustar a extensão no index.html.

import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "assets", "city");
mkdirSync(OUT, { recursive: true });

const W = 1600;
const H = 900;

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
const n = (v) => Math.round(v * 10) / 10;

function layer(cfg) {
  const r = rng(cfg.seed);
  const body = [];
  const wins = new Map(); // "cor|opacidade" -> path
  const extras = [];

  const addWin = (x, y, w, h, color, op) => {
    const k = color + "|" + op;
    wins.set(k, (wins.get(k) || "") + `M${n(x)} ${n(y)}h${w}v${h}h${-w}z`);
  };

  function building(x, w, h) {
    const top = H - h;
    // corpo (e coroamento escalonado, às vezes)
    body.push(`<rect x="${n(x)}" y="${n(top)}" width="${n(w)}" height="${n(h + 4)}"/>`);
    if (r() < 0.45 && w > 70) {
      const sw = w * (0.4 + r() * 0.3);
      const sh = 14 + r() * 40;
      body.push(`<rect x="${n(x + (w - sw) / 2)}" y="${n(top - sh)}" width="${n(sw)}" height="${n(sh + 2)}"/>`);
    }
    // antena
    if (r() < cfg.antenna) {
      const ax = x + w * (0.25 + r() * 0.5);
      const ah = 30 + r() * 70;
      body.push(`<rect x="${n(ax)}" y="${n(top - ah)}" width="2" height="${n(ah + 2)}"/>`);
      extras.push(
        `<circle cx="${n(ax + 1)}" cy="${n(top - ah)}" r="2.6" fill="${r() < 0.5 ? "#ff4d6d" : "#38BDF8"}" opacity=".9"/>`
      );
    }
    // faixa de luz na borda
    if (cfg.edge && r() < 0.7) {
      extras.push(
        `<rect x="${n(x + w - 2)}" y="${n(top)}" width="2" height="${n(h)}" fill="${cfg.edge}" opacity="${cfg.edgeOp}"/>`
      );
    }
    // janelas
    const { ww, wh, gx, gy } = cfg.win;
    const pad = 7;
    const cols = Math.floor((w - pad * 2 + gx) / (ww + gx));
    const rows = Math.floor((h - pad * 2 - 12 + gy) / (wh + gy));
    if (cols < 1) return;
    const ox = x + (w - (cols * (ww + gx) - gx)) / 2;
    const density = cfg.winProb * (0.5 + r());
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        if (r() > density) continue;
        const [c, o] = pick(r, cfg.winColors);
        addWin(ox + i * (ww + gx), top + 12 + j * (wh + gy), ww, wh, c, o);
      }
    }
  }

  if (cfg.sides) {
    // camada de enquadramento: torres só nas laterais
    for (const [from, to] of cfg.sides) {
      let x = from;
      while (x < to) {
        const w = cfg.minW + r() * (cfg.maxW - cfg.minW);
        const edgeBoost = 1 - Math.abs((x - from) / (to - from) - (from < 800 ? 0 : 1)) * 0.5;
        const h = (cfg.minH + r() * (cfg.maxH - cfg.minH)) * edgeBoost;
        building(x, w, h);
        x += w - 4;
      }
    }
  } else {
    let x = -30;
    while (x < W + 30) {
      const w = cfg.minW + r() * (cfg.maxW - cfg.minW);
      const h = cfg.minH + Math.pow(r(), 1.4) * (cfg.maxH - cfg.minH);
      building(x, w, h);
      x += w * (0.55 + r() * 0.5) - (r() < 0.3 ? 14 : 0);
    }
  }

  const winSvg = [...wins]
    .map(([k, d]) => {
      const [c, o] = k.split("|");
      return `<path d="${d}" fill="${c}" opacity="${o}"/>`;
    })
    .join("");

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice">` +
    `<defs><linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${cfg.fill}"/><stop offset="1" stop-color="${cfg.fillBottom}"/></linearGradient></defs>` +
    `<g fill="url(#f)">${body.join("")}</g>` +
    winSvg +
    extras.join("") +
    `</svg>`;
  writeFileSync(join(OUT, cfg.file), svg);
  console.log(cfg.file, Math.round(svg.length / 1024) + " KB");
}

// Camada 1 — fundo distante (azulada, fria, quase sem janelas)
layer({
  file: "camada-1-fundo.svg", seed: 11,
  fill: "#17243a", fillBottom: "#0e1726",
  minW: 60, maxW: 150, minH: 300, maxH: 520, antenna: 0.35,
  win: { ww: 3, wh: 4, gx: 7, gy: 9 }, winProb: 0.16,
  winColors: [["#38BDF8", 0.35], ["#2563EB", 0.4], ["#cfe9ff", 0.25]],
  edge: "#38BDF8", edgeOp: 0.12,
});

// Camada 2 — meio (prédios médios, janelas azuis)
layer({
  file: "camada-2-meio.svg", seed: 29,
  fill: "#101a29", fillBottom: "#0a111b",
  minW: 70, maxW: 170, minH: 230, maxH: 500, antenna: 0.3,
  win: { ww: 4, wh: 6, gx: 8, gy: 10 }, winProb: 0.24,
  winColors: [["#38BDF8", 0.55], ["#2563EB", 0.65], ["#e6f4ff", 0.5], ["#7dd3fc", 0.45]],
  edge: "#38BDF8", edgeOp: 0.2,
});

// Camada 3 — perto (altos, escuros, janelas mais vivas)
layer({
  file: "camada-3-perto.svg", seed: 53,
  fill: "#0b1219", fillBottom: "#070b10",
  minW: 90, maxW: 220, minH: 150, maxH: 430, antenna: 0.25,
  win: { ww: 5, wh: 7, gx: 9, gy: 12 }, winProb: 0.26,
  winColors: [["#38BDF8", 0.8], ["#2563EB", 0.85], ["#ffffff", 0.7], ["#fbbf24", 0.55]],
  edge: "#38BDF8", edgeOp: 0.35,
});

// Camada 4 — primeiro plano (torres só nas laterais, quase pretas)
layer({
  file: "camada-4-frente.svg", seed: 97,
  fill: "#06090d", fillBottom: "#030507",
  minW: 110, maxW: 190, minH: 380, maxH: 760, antenna: 0.2,
  win: { ww: 6, wh: 8, gx: 12, gy: 16 }, winProb: 0.12,
  winColors: [["#38BDF8", 0.9], ["#2563EB", 0.9], ["#ffffff", 0.8]],
  edge: "#38BDF8", edgeOp: 0.5,
  sides: [[-40, 250], [1350, 1640]],
});
