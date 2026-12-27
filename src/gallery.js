// Os quadros da galeria: capturas reais de cada projeto, que se abrem com um clique.
import * as THREE from 'three';
import { DEF, PLACES } from './world.js';

export const SITES = [
  { img: 'assets/galeria/ilha.webp', href: '#inicio', name: 'Este portfólio' },
  { img: 'assets/galeria/cafeteria.webp', href: 'projetos/cafeteria/index.html', name: 'Torra & Tempo' },
  { img: 'assets/galeria/odonto.webp', href: 'projetos/odonto/index.html', name: 'Lume Odontologia' },
  { img: 'assets/galeria/academia.webp', href: 'projetos/academia/index.html', name: 'Pulso Academia' }
];
const PW = 3.25, PH = PW * 800 / 620;

export function createGallery({ world, parent, maxAniso }) {
  const { x0, z, y } = PLACES.gallery;
  const group = new THREE.Group();
  parent.add(group);
  const loader = new THREE.TextureLoader();
  const plane = new THREE.PlaneGeometry(PW, PH), rim = new THREE.BoxGeometry(PW + 0.22, PH + 0.22, 0.12);
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x0f1424, roughness: 0.5, emissive: 0x38bdf8, emissiveIntensity: 0 });
  const shops = world.shops.map((p, i) => ({ img: world.clients[i].foto, href: world.clients[i].link, name: world.clients[i].nome, client: true, at: p }));
  const panels = [...SITES, ...shops].map((s, i) => {
    const g = new THREE.Group();
    const base = s.at ? new THREE.Vector3(s.at.x, s.at.y + 2.55, s.at.z + 0.08) : new THREE.Vector3(x0 + i * 5 + 2, y + 3.35, z + 1.08);
    g.position.copy(base);
    const mat = new THREE.MeshBasicMaterial({ color: 0x0f1424 });
    const pic = new THREE.Mesh(plane, mat), fr = new THREE.Mesh(rim, rimMat.clone());
    pic.position.z = 0.07; fr.castShadow = true;
    g.add(fr, pic);
    g.visible = false;
    group.add(g);
    return { g, base, pic, fr, site: s, hover: 0, want: 0, ready: false };
  });
  return {
    group, panels,
    load() {
      panels.forEach((p) => p.site.img && loader.load(p.site.img, (t) => {
        t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso;
        p.pic.material.map = t; p.pic.material.color.setScalar(0.9); p.pic.material.needsUpdate = true;
        p.ready = true; this.check();
      }));
    },
    // some se alguém quebrar a parede atrás do quadro
    check() {
      panels.forEach((p, i) => {
        let ok = p.ready;
        if (p.site.at) { const a = p.site.at; p.g.visible = ok && [0, 1, 2, 3].every((k) => DEF[world.get(Math.floor(a.x), a.y + k, a.z - 1)].kind === 1); return; }
        for (let yy = y + 2; yy <= y + 4; yy++) for (let x = x0 + i * 5 + 1; x <= x0 + i * 5 + 2; x++) if (DEF[world.get(x, yy, z)].kind !== 1) ok = false;
        p.g.visible = ok;
      });
    },
    highlight(i) { panels.forEach((p, k) => { p.want = k === i ? 1 : 0; }); },
    hit(ray, maxT) {
      for (let i = 0; i < panels.length; i++) {
        if (!panels[i].g.visible) continue;
        const h = ray.intersectObject(panels[i].pic, false)[0];
        if (h && h.distance < maxT + 0.6) return i;
      }
      return -1;
    },
    update(dt, night) {
      for (const p of panels) {
        p.hover += (p.want - p.hover) * (1 - Math.exp(-dt * 9));
        p.g.position.z = p.base.z + p.hover * 0.55;
        p.g.scale.setScalar(1 + p.hover * 0.07);
        p.fr.material.emissiveIntensity = p.hover * 0.9 + night * 0.12;
      }
    }
  };
}
