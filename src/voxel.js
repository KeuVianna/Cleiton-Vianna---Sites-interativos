// Ajudantes para montar coisas pequenas com caixas coloridas (bonecos, bichos, balão) numa única malha.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const voxelMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });

// parts: [x, y, z (centro), largura, altura, profundidade, cor]
export function voxelGeometry(parts) {
  const c = new THREE.Color();
  const list = parts.map(([x, y, z, w, h, d, color]) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.deleteAttribute('uv');
    g.translate(x, y, z);
    c.set(color);
    const n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  });
  const merged = mergeGeometries(list);
  list.forEach((g) => g.dispose());
  return merged;
}
export function voxelMesh(parts, mat = voxelMat) {
  const m = new THREE.Mesh(voxelGeometry(parts), mat);
  m.castShadow = true;
  return m;
}
