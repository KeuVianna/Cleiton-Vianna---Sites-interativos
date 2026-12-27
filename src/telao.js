// Celular gigante de blocos que flutua na ilha e passa as capas dos vídeos.
import * as THREE from 'three';

export function createTelao(parent, at, azimuth) {
  const U = 0.75, NX = 11, NY = 19; // moldura em cubos
  const g = new THREE.Group();
  g.position.set(...at);
  g.rotation.y = THREE.MathUtils.degToRad(azimuth);
  parent.add(g);
  const cells = [];
  for (let x = 0; x < NX; x++) for (let y = 0; y < NY; y++) {
    const edge = x === 0 || y === 0 || x === NX - 1 || y === NY - 1;
    const corner = (x === 0 || x === NX - 1) && (y === 0 || y === NY - 1);
    if (!corner) cells.push([x, y, edge ? 0 : -1, edge]);
  }
  const body = new THREE.InstancedMesh(new THREE.BoxGeometry(U, U, U), new THREE.MeshStandardMaterial({ roughness: 0.75 }), cells.length);
  const m = new THREE.Matrix4(), c = new THREE.Color();
  cells.forEach(([x, y, z, edge], i) => {
    m.makeTranslation((x - (NX - 1) / 2) * U, (y - (NY - 1) / 2) * U, z * U);
    body.setMatrixAt(i, m);
    body.setColorAt(i, c.set(edge ? ((x + y) % 2 ? '#2c3960' : '#24304f') : '#141a2c'));
  });
  body.castShadow = true;
  g.add(body);
  const h = (NY - 2) * U, w = (NX - 2) * U;
  const mat = new THREE.MeshBasicMaterial({ color: 0x223055, toneMapped: false, fog: false });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  screen.position.z = 0.12;
  g.add(screen);

  const imgs = [...document.querySelectorAll('.vid img')].map((i) => i.getAttribute('src'));
  const loader = new THREE.TextureLoader();
  const tex = [];
  let cur = -1, hold = 0, asked = false, turn = 0;
  function show(i) {
    if (!imgs.length) return;
    i = (i + imgs.length) % imgs.length;
    if (i === cur) return;
    const use = (t) => { cur = i; mat.map = t; mat.color.set(0xffffff); mat.needsUpdate = true; turn = 1; };
    if (tex[i]) { use(tex[i]); return; }
    loader.load(imgs[i], (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      // a capa é 9:16 e a tela é um pouco mais larga: corta a sobra em cima e embaixo
      const k = (w / h) / (9 / 16);
      if (k > 1) { t.repeat.set(1, 1 / k); t.offset.set(0, (1 - 1 / k) / 2); } else { t.repeat.set(k, 1); t.offset.set((1 - k) / 2, 0); }
      tex[i] = t; use(t);
    });
  }
  addEventListener('vitrine:destaque', (e) => { hold = 5; show(e.detail); });
  const baseY = at[1], baseR = g.rotation.y;
  return {
    group: g,
    // perto: 0 longe da seção de vídeos, 1 em cima dela. As capas só carregam quando ela se aproxima.
    update(dt, time, perto, calm) {
      g.visible = perto > 0.02;
      if (!g.visible) return;
      if (!asked) { asked = true; show(0); }
      g.scale.setScalar(Math.max(0.001, 1 - (1 - perto) ** 3));
      if (!calm) { g.position.y = baseY + Math.sin(time * 0.9) * 0.3; g.rotation.y = baseR + Math.sin(time * 0.6) * 0.09 + turn * turn * 0.7; }
      turn = Math.max(0, turn - dt * 2.2);
      hold -= dt;
      if (hold <= 0) { hold = 3.2; if (cur >= 0 && !calm) show(cur + 1); }
    }
  };
}
