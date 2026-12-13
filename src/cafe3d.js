// Cafeteria (projeto fictício): xícara de porcelana em 3D com latte art, vapor e grãos flutuando.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const host = document.getElementById('cup3d');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
} catch (e) { host.classList.add('no-gl'); throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
host.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;

const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
camera.position.set(0, 4.6, 7.2);
camera.lookAt(0, 0.75, 0);

scene.add(new THREE.HemisphereLight(0xffe6cc, 0x2a1810, 0.6));
const key = new THREE.DirectionalLight(0xffd9b0, 2.6);
key.position.set(-3.5, 6, 3);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 20 });
key.shadow.radius = 6;
key.shadow.bias = -0.0005;
scene.add(key);
const rim = new THREE.DirectionalLight(0xff9a5c, 1.8);
rim.position.set(4, 2.5, -4);
scene.add(rim);

const ceramic = new THREE.MeshPhysicalMaterial({ color: 0xf5efe6, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08, sheen: 0.2 });
const V = (x, y) => new THREE.Vector2(x, y);

const cup = new THREE.Group();
// xícara (perfil girado)
const body = new THREE.Mesh(new THREE.LatheGeometry([
  V(0, 0), V(0.5, 0), V(0.56, 0.03), V(0.6, 0.12), V(0.7, 0.45), V(0.82, 0.85), V(0.9, 1.1), V(0.93, 1.2), V(0.92, 1.235),
  V(0.89, 1.24), V(0.86, 1.18), V(0.79, 0.9), V(0.67, 0.5), V(0.56, 0.18), V(0, 0.14)
], 128), ceramic);
body.castShadow = body.receiveShadow = true;
cup.add(body);
// alça
const handle = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.065, 24, 72, Math.PI * 1.15), ceramic);
handle.rotation.z = -Math.PI * 0.575;
handle.position.set(0.82, 0.68, 0);
handle.castShadow = true;
cup.add(handle);
// pires
const saucer = new THREE.Mesh(new THREE.LatheGeometry([
  V(0, 0), V(0.75, 0), V(0.8, 0.02), V(1.25, 0.08), V(1.55, 0.17), V(1.6, 0.21), V(1.56, 0.23), V(1.25, 0.13), V(0.85, 0.09), V(0, 0.09)
], 128), ceramic);
saucer.position.y = -0.09;
saucer.castShadow = saucer.receiveShadow = true;
cup.add(saucer);
cup.position.y = 0.09;

// latte art desenhada em canvas
function latteTexture() {
  const S = 1024, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const c = cv.getContext('2d');
  const g = c.createRadialGradient(S / 2, S / 2, S * 0.05, S / 2, S / 2, S / 2);
  g.addColorStop(0, '#B8784A'); g.addColorStop(0.55, '#9A5C34'); g.addColorStop(0.92, '#6A3A1F'); g.addColorStop(1, '#4A2614');
  c.fillStyle = g; c.fillRect(0, 0, S, S);
  for (let i = 0; i < 9000; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '255,230,200' : '60,30,15'},${Math.random() * 0.06})`; c.fillRect(Math.random() * S, Math.random() * S, 2, 2); }
  c.save();
  c.translate(S / 2, S * 0.56);
  c.fillStyle = '#F6E8D2';
  c.shadowColor = 'rgba(120,70,40,.5)'; c.shadowBlur = 18;
  // tulipa: corações empilhados
  const heart = (y, w, h) => {
    c.beginPath();
    c.moveTo(0, y + h * 0.55);
    c.bezierCurveTo(-w * 0.9, y + h * 0.1, -w * 0.75, y - h * 0.6, 0, y - h * 0.25);
    c.bezierCurveTo(w * 0.75, y - h * 0.6, w * 0.9, y + h * 0.1, 0, y + h * 0.55);
    c.fill();
  };
  heart(150, 330, 230);
  c.fillStyle = '#9A5C34'; heart(70, 250, 150);
  c.fillStyle = '#F6E8D2'; heart(40, 260, 170);
  c.fillStyle = '#9A5C34'; heart(-30, 180, 110);
  c.fillStyle = '#F6E8D2'; heart(-55, 190, 130);
  c.fillStyle = '#9A5C34'; heart(-110, 120, 80);
  c.fillStyle = '#F6E8D2'; heart(-130, 130, 95);
  c.strokeStyle = '#9A5C34'; c.lineWidth = 9; c.lineCap = 'round';
  c.beginPath(); c.moveTo(0, -210); c.quadraticCurveTo(6, 40, 0, 250); c.stroke();
  c.restore();
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.855, 96), new THREE.MeshPhysicalMaterial({ map: latteTexture(), roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.2 }));
coffee.rotation.x = -Math.PI / 2;
coffee.position.y = 1.1;
cup.add(coffee);
scene.add(cup);

// sombra no "balcão"
const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({ opacity: 0.32 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

// vapor
const steamMat = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 } },
  transparent: true, depthWrite: false,
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform float uTime; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
    float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
    float fbm(vec2 p){ float s=0., a=.5; for(int i=0;i<5;i++){ s+=a*n(p); p*=2.03; a*=.5; } return s; }
    void main(){
      vec2 uv = vUv;
      uv.x += (fbm(vec2(uv.y*2.0 - uTime*0.25, 1.7)) - 0.5) * 0.6 * uv.y;
      float f = fbm(vec2(uv.x*3.0, uv.y*2.2 - uTime*0.45));
      float mask = smoothstep(0.0, 0.18, uv.y) * smoothstep(1.0, 0.45, uv.y) * smoothstep(0.5, 0.12, abs(uv.x-0.5));
      float a = smoothstep(0.48, 0.78, f) * mask * 0.55;
      gl_FragColor = vec4(vec3(1.0, 0.97, 0.93), a);
    }`
});
const steam = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.6), steamMat);
steam.position.set(0, 2.55, 0);
scene.add(steam);

// grãos de café flutuando
const beanGeo = new THREE.SphereGeometry(0.15, 32, 20);
{
  const p = beanGeo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    x *= 1; y *= 0.68; z *= 1.38;
    if (y > 0) y -= 0.05 * Math.exp(-Math.pow((x - Math.sin(z * 9) * 0.012) / 0.022, 2));
    p.setXYZ(i, x, y, z);
  }
  beanGeo.computeVertexNormals();
}
const beanMat = new THREE.MeshPhysicalMaterial({ color: 0x4a2716, roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.4 });
const beans = [];
for (let i = 0; i < 16; i++) {
  const m = new THREE.Mesh(beanGeo, beanMat);
  const a = (i / 16) * Math.PI * 2 + Math.random() * 0.3;
  const r = 1.9 + Math.random() * 0.7;
  m.userData = { a, r, y: 0.5 + Math.random() * 1.9, s: 0.15 + Math.random() * 0.25, ph: Math.random() * 6 };
  m.scale.setScalar(0.8 + Math.random() * 0.6);
  m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
  m.castShadow = true;
  scene.add(m);
  beans.push(m);
}

// tamanho, mouse e scroll
function resize() {
  const w = host.clientWidth, h = host.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const far = w / h < 0.9 ? 1.3 : 1;
  camera.position.set(0, 4.6 * far, 7.2 * far);
  camera.lookAt(0, 0.75, 0);
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(host);
resize();
const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
addEventListener('pointermove', (e) => { mouse.x = e.clientX / innerWidth - 0.5; mouse.y = e.clientY / innerHeight - 0.5; }, { passive: true });
let visible = true;
new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(host);

// arrastar gira a xícara
let drag = null, spin = 0, spinV = 0;
host.addEventListener('pointerdown', (e) => { drag = e.clientX; host.setPointerCapture(e.pointerId); });
host.addEventListener('pointermove', (e) => { if (drag !== null) { spinV = (e.clientX - drag) * 0.01; spin += spinV; drag = e.clientX; } });
host.addEventListener('pointerup', () => { drag = null; });

let last = performance.now(), t = 0;
renderer.setAnimationLoop(() => {
  const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!visible) return;
  t += reduce ? 0 : dt;
  steamMat.uniforms.uTime.value = t;
  if (drag === null) { spinV *= 0.94; spin += spinV + (reduce ? 0 : dt * 0.18); }
  const sc = Math.min(1, scrollY / innerHeight);
  mouse.sx += (mouse.x - mouse.sx) * 0.05;
  mouse.sy += (mouse.y - mouse.sy) * 0.05;
  cup.rotation.y = spin + sc * 1.2;
  cup.rotation.x = mouse.sy * 0.25 + sc * 0.25;
  cup.rotation.z = -mouse.sx * 0.12;
  steam.quaternion.copy(camera.quaternion);
  steam.position.x = Math.sin(cup.rotation.z) * -1.1;
  beans.forEach((b) => {
    const u = b.userData;
    const a = u.a + t * u.s * 0.4;
    b.position.set(Math.cos(a) * u.r, u.y + Math.sin(t * 0.8 + u.ph) * 0.18 - sc * 1.5, Math.sin(a) * u.r * 0.6);
    b.rotation.x += dt * u.s;
    b.rotation.y += dt * u.s * 0.7;
  });
  renderer.render(scene, camera);
});
