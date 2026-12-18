// Scroll-driven 3D story: a plot, a prompt, a plan, then the house rises, grows a garden and lights up at night.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const seg = (c, a, b) => clamp01((c - a) / (b - a));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const outBack = (t) => { if (t <= 0) return 0; if (t >= 1) return 1; const k = 1.9; return 1 + (k + 1) * (t - 1) ** 3 + k * (t - 1) ** 2; };
const outBounce = (t) => {
  const n = 7.5625, d = 2.75;
  if (t < 1 / d) return n * t * t;
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
  return n * (t -= 2.625 / d) * t + 0.984375;
};

export const STORY_END = 7.6;
export const ACTS = [
  ['ACT I', 'The <em>land.</em>'], ['ACT II', 'The <em>word.</em>'], ['ACT III', 'The <em>plan.</em>'],
  ['ACT IV', 'The <em>rise.</em>'], ['ACT V', 'The <em>shelter.</em>'], ['ACT VI', 'The <em>garden.</em>'], ['ACT VII', 'The <em>light.</em>'],
];

const JSON_TEXT = `{
  "levels": 2,
  "plot": { "w": 18, "d": 26, "units": "m" },
  "rooms": [
    { "name": "Living",  "w": 6.8, "d": 5.3 },
    { "name": "Kitchen", "w": 4.8, "d": 4.3 },
    { "name": "Study",   "w": 3.8, "d": 3.3 },
    { "name": "Bedroom", "level": 1, "w": 5.3, "d": 4.8 },
    …6 more
  ],
  "roof": "flat", "solar": true,
  "landscape": ["pool", "lawn", "trees×11"]
}`;

// ---------- the house, in metres (x right, z towards the street) ----------
const H1 = 3.2, SLAB = 0.3, H2 = 3.0, T = 0.25;
const L2 = H1 + SLAB;
const GROUND_WALLS = [
  [-6, -6.5, 6, -6.5], [6, -6.5, 6, 2.5], [6, 2.5, -6, 2.5], [-6, 2.5, -6, -6.5],
  [1, -6.5, 1, -0.5], [1, -2, 6, -2], [-6, -3, -2, -3], [-2, -6.5, -2, -3],
];
const UPPER_WALLS = [
  [-6, -6.5, 4.5, -6.5], [4.5, -6.5, 4.5, 3.5], [4.5, 3.5, -6, 3.5], [-6, 3.5, -6, -6.5],
  [-0.5, -6.5, -0.5, 3.5], [-6, -1.5, -0.5, -1.5],
];
// [face, along, y, w, h, level]; face: front/back on z walls, left/right on x walls
const WINDOWS = [
  ['f', -3, 1.35, 4.2, 2.5, 0], ['f', 4.3, 1.6, 2.0, 1.2, 0], ['b', -4, 1.7, 2.2, 1.2, 0], ['b', 3.5, 1.9, 1.4, 0.8, 0],
  ['l', -1, 1.6, 2.4, 1.4, 0], ['r', 0.5, 1.6, 1.8, 1.2, 0],
  ['f', -3.3, 1.5, 4.6, 1.8, 1], ['f', 2, 1.5, 3.2, 1.8, 1], ['b', -3, 1.6, 3, 1.2, 1], ['b', 2, 1.6, 2, 1.2, 1],
  ['l', 1, 1.6, 2, 1.4, 1], ['r', -2, 1.4, 2.4, 2.2, 1],
];
const LABELS = [
  ['LIVING', '6.8 × 5.3', -2.5, 0], ['STUDY', '3.8 × 3.3', -4, -4.8], ['STAIR', '', -0.5, -4.8],
  ['KITCHEN', '4.8 × 4.3', 3.5, 0.3], ['BATH', '4.8 × 4.3', 3.5, -4.3],
];
const TREES = [
  [-7.4, -11], [-7.6, -5], [-7.2, 1.5], [-7.8, 8.5], [7.4, -11.2], [7.6, -6], [-7.6, 11.8], [-4.5, -11.6], [7.9, -0.5], [-4, 12], [0.5, -11.8],
];

function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = clamp(vP.y*1.6+0.12,0.,1.); gl_FragColor = vec4(mix(bottom, top, pow(h,0.8)),1.); }',
  });
}

// palette keyframes for the time-of-day sweep (blueprint is separate)
const TIMES = [
  { t: 0.0, name: 'Morning', top: 0x5b8fd6, bot: 0xf3d9b8, sun: 0xffe2b0, si: 2.6, hemi: 0.9, elev: 18, win: 0.0, bloom: 0.25 },
  { t: 0.3, name: 'Midday', top: 0x3f7fd0, bot: 0xcfe4f5, sun: 0xffffff, si: 3.0, hemi: 1.0, elev: 68, win: 0.0, bloom: 0.2 },
  { t: 0.6, name: 'Golden hour', top: 0x3c4a86, bot: 0xffa860, sun: 0xffb060, si: 2.4, hemi: 0.6, elev: 8, win: 0.6, bloom: 0.45 },
  { t: 0.8, name: 'Dusk', top: 0x1a1845, bot: 0xd8607a, sun: 0xff7a6a, si: 0.7, hemi: 0.35, elev: -2, win: 0.7, bloom: 0.42 },
  { t: 1.0, name: 'Night', top: 0x02040d, bot: 0x0c1a3c, sun: 0x8fb4ff, si: 0.3, hemi: 0.22, elev: 35, win: 0.95, bloom: 0.5 },
];
function timeAt(t) {
  let i = 0;
  while (i < TIMES.length - 2 && t > TIMES[i + 1].t) i++;
  const a = TIMES[i], b = TIMES[i + 1], k = smooth(clamp01((t - a.t) / (b.t - a.t)));
  const col = (x, y) => new THREE.Color(x).lerp(new THREE.Color(y), k);
  return {
    name: k < 0.5 ? a.name : b.name, top: col(a.top, b.top), bot: col(a.bot, b.bot), sun: col(a.sun, b.sun),
    si: lerp(a.si, b.si, k), hemi: lerp(a.hemi, b.hemi, k), elev: lerp(a.elev, b.elev, k), win: lerp(a.win, b.win, k), bloom: lerp(a.bloom, b.bloom, k),
  };
}

const CAM = [
  [0.0, [0, 62, 0.6], [0, 0, -0.5]],
  [1.0, [0, 48, 8], [0, 0, -1]],
  [2.4, [3, 34, 15], [0, 0, -1.5]],
  [3.2, [21, 22, 26], [0, 1.4, -2]],
  [4.0, [25, 11, 17], [0, 2.2, -2]],
  [5.0, [-21, 13, 22], [0, 3, -2]],
  [6.0, [17, 6.5, 26], [1, 2.6, 0]],
  [6.8, [-15, 4.2, 23], [0, 3.6, -1]],
  [7.6, [9.5, 2.1, 19], [0, 4.1, -2]],
];
function camAt(c) {
  let i = 0;
  while (i < CAM.length - 2 && c > CAM[i + 1][0]) i++;
  const a = CAM[i], b = CAM[i + 1], k = smooth(clamp01((c - a[0]) / (b[0] - a[0])));
  return { pos: new THREE.Vector3(...a[1]).lerp(new THREE.Vector3(...b[1]), k), tgt: new THREE.Vector3(...a[2]).lerp(new THREE.Vector3(...b[2]), k) };
}

export function createStory({ canvas, labelsEl, hud, reduced, fixed }) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0b1838, 70, 240);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 900);

  const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), skyMaterial());
  scene.add(sky);

  const hemi = new THREE.HemisphereLight(0xcfe4ff, 0x3a3020, 0.6);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 160 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  // ground + blueprint grid
  const groundMat = new THREE.MeshStandardMaterial({ color: 0x0b1838, roughness: 1 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  const grid = new THREE.GridHelper(160, 160, 0x2f6fb0, 0x1a3d70);
  grid.material.transparent = true;
  grid.position.y = 0.005;
  scene.add(grid);

  // neighbourhood massing (appears with the walls)
  const hood = new THREE.Group();
  const hoodMat = new THREE.MeshStandardMaterial({ color: 0xbfc3c9, roughness: 0.95 });
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 46; i++) {
    const ang = rnd() * Math.PI * 2, r = 42 + rnd() * 90;
    const h = 4 + rnd() * 14, w = 6 + rnd() * 10, d = 6 + rnd() * 10;
    const g = new THREE.BoxGeometry(w, h, d); g.translate(0, h / 2, 0);
    const m = new THREE.Mesh(g, hoodMat);
    m.position.set(Math.cos(ang) * r, 0, Math.sin(ang) * r);
    m.rotation.y = rnd() * Math.PI;
    m.castShadow = false; m.receiveShadow = true;
    m.userData.delay = rnd();
    hood.add(m);
  }
  scene.add(hood);

  // plot boundary (dashed, drawn progressively)
  const plotPts = [];
  const corners = [[-9, 13], [9, 13], [9, -13], [-9, -13], [-9, 13]];
  for (let i = 0; i < 4; i++) {
    const [x1, z1] = corners[i], [x2, z2] = corners[i + 1];
    const n = Math.round(Math.hypot(x2 - x1, z2 - z1) * 2);
    for (let k = 0; k < n; k++) plotPts.push(new THREE.Vector3(lerp(x1, x2, k / n), 0.03, lerp(z1, z2, k / n)));
  }
  plotPts.push(plotPts[0].clone());
  const plotLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(plotPts),
    new THREE.LineDashedMaterial({ color: new THREE.Color(0xffb547).multiplyScalar(2.2), dashSize: 0.7, gapSize: 0.45 }));
  plotLine.computeLineDistances();
  scene.add(plotLine);

  // pin
  const pin = new THREE.Group();
  const pinMat = new THREE.MeshStandardMaterial({ color: 0xff3d5a, emissive: 0xff2244, emissiveIntensity: 1.4, roughness: 0.3 });
  const head = new THREE.Mesh(new THREE.SphereGeometry(1.1, 32, 16), pinMat); head.position.y = 3.6;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.8, 32), pinMat); tip.rotation.x = Math.PI; tip.position.y = 1.4;
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 8), new THREE.MeshBasicMaterial({ color: 0xffffff })); dot.position.set(0, 3.6, 1.0);
  pin.add(head, tip, dot);
  pin.position.set(0, 0, -2);
  scene.add(pin);
  const ripple = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.1, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff5d8f).multiplyScalar(2), transparent: true, side: THREE.DoubleSide }));
  ripple.rotation.x = -Math.PI / 2; ripple.position.set(0, 0.05, -2);
  scene.add(ripple);

  // plan lines (wall centre lines + dimensions)
  const planPts = [];
  GROUND_WALLS.forEach(([x1, z1, x2, z2]) => planPts.push(new THREE.Vector3(x1, 0.04, z1), new THREE.Vector3(x2, 0.04, z2)));
  const planLines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(planPts),
    new THREE.LineBasicMaterial({ color: new THREE.Color(0x5ef1ff).multiplyScalar(2.4), transparent: true }));
  scene.add(planLines);
  const dimPts = [[-6, 4.2, 6, 4.2], [-6, 3.8, -6, 4.6], [6, 3.8, 6, 4.6], [7.4, -6.5, 7.4, 2.5], [7, -6.5, 7.8, -6.5], [7, 2.5, 7.8, 2.5]]
    .flatMap(([a, b, c, d]) => [new THREE.Vector3(a, 0.04, b), new THREE.Vector3(c, 0.04, d)]);
  const dims = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(dimPts),
    new THREE.LineBasicMaterial({ color: new THREE.Color(0xffb547).multiplyScalar(2), transparent: true }));
  scene.add(dims);

  // materials
  const plaster = new THREE.MeshStandardMaterial({ color: 0xf1ede6, roughness: 0.88 });
  const timber = new THREE.MeshStandardMaterial({ color: 0x8a5737, roughness: 0.7 });
  const slabMat = new THREE.MeshStandardMaterial({ color: 0x2b2e36, roughness: 0.6 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1b2f4f, metalness: 0.7, roughness: 0.08, emissive: 0xffb35c, emissiveIntensity: 0 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x3b2417, roughness: 0.6 });

  function wall([x1, z1, x2, z2], h, base, mat) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const g = new THREE.BoxGeometry(len + T, h, T); g.translate(0, h / 2, 0);
    const m = new THREE.Mesh(g, mat);
    m.position.set((x1 + x2) / 2, base, (z1 + z2) / 2);
    m.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
    m.castShadow = m.receiveShadow = true;
    m.scale.y = 0.0001;
    scene.add(m);
    return m;
  }
  const gWalls = GROUND_WALLS.map((w) => wall(w, H1, 0, plaster));
  const uWalls = UPPER_WALLS.map((w) => wall(w, H2, L2, timber));

  function box(w, h, d, mat, x, y, z) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; scene.add(m); return m;
  }
  const slab = box(12.5, SLAB, 10.4, slabMat, 0, H1 + SLAB / 2, -1.5);
  slab.scale.set(0.0001, 1, 0.0001);
  const roof = box(11.6, 0.32, 11.2, slabMat, -0.75, L2 + H2 + 0.16, -1.5);
  const solar = new THREE.Group();
  const panelMat = new THREE.MeshStandardMaterial({ color: 0x14244a, metalness: 0.8, roughness: 0.2, emissive: 0x0a1a40, emissiveIntensity: 0.3 });
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 1.0), panelMat);
    p.position.set(-4.4 + i * 1.8, 0.5, -5 + j * 1.4); p.rotation.x = -0.35; p.castShadow = true; solar.add(p);
  }
  solar.position.y = L2 + H2 + 0.3;
  scene.add(solar);
  const railMat = new THREE.MeshStandardMaterial({ color: 0x9fd6ff, transparent: true, opacity: 0.25, metalness: 0.4, roughness: 0.05 });
  const rail = box(1.5, 1.0, 0.04, railMat, 5.25, L2 + 0.5, 3.6);
  const rail2 = box(0.04, 1.0, 10, railMat, 6.1, L2 + 0.5, -1.5);
  [rail, rail2].forEach((r) => { r.castShadow = false; r.scale.y = 0.0001; });

  const wins = WINDOWS.map(([face, along, y, w, h, lvl]) => {
    const base = lvl ? L2 : 0;
    const zf = lvl ? 3.5 : 2.5, xr = lvl ? 4.5 : 6, off = T / 2 + 0.03;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), glassMat);
    if (face === 'f') m.position.set(along, base + y, zf + off);
    if (face === 'b') m.position.set(along, base + y, -6.5 - off);
    if (face === 'l') { m.position.set(-6 - off, base + y, along); m.rotation.y = Math.PI / 2; }
    if (face === 'r') { m.position.set(xr + off, base + y, along); m.rotation.y = Math.PI / 2; }
    m.scale.set(1, 0.0001, 1);
    m.userData.lvl = lvl;
    scene.add(m);
    return m;
  });
  const door = box(1.0, 2.2, 0.08, doorMat, 1.9, 1.1, 2.5 + T / 2 + 0.04);
  door.scale.y = 0.0001;

  // landscape
  const lawnMat = new THREE.MeshStandardMaterial({ color: 0x5f8f3e, roughness: 1 });
  const lawn = new THREE.Mesh(new THREE.PlaneGeometry(18, 26), lawnMat);
  lawn.rotation.x = -Math.PI / 2; lawn.position.y = 0.012; lawn.receiveShadow = true; lawn.scale.set(0.0001, 0.0001, 1);
  scene.add(lawn);
  const stone = new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.9 });
  const path = box(1.4, 0.06, 10.5, stone, 1.9, 0.03, 7.75);
  path.scale.z = 0.0001;
  const deck = box(6.2, 0.1, 5.8, new THREE.MeshStandardMaterial({ color: 0x9a6b46, roughness: 0.8 }), 5.75, 0.05, 7.25);
  deck.scale.set(0.0001, 1, 0.0001);
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x1fa6c9, roughness: 0.05, metalness: 0.2, emissive: 0x18c8ff, emissiveIntensity: 0.15, transparent: true, opacity: 0.92 });
  const water = box(4.4, 0.05, 4.0, waterMat, 5.75, 0.11, 7.25);
  water.castShadow = false; water.scale.set(0.0001, 1, 0.0001);
  const wallLow = new THREE.MeshStandardMaterial({ color: 0xcfc8ba, roughness: 0.95 });
  const fence = [[-9, -13, 9, -13], [9, -13, 9, 13], [9, 13, 3.2, 13], [0.6, 13, -9, 13], [-9, 13, -9, -13]]
    .map(([x1, z1, x2, z2]) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const g = new THREE.BoxGeometry(len, 1.1, 0.2); g.translate(0, 0.55, 0);
      const m = new THREE.Mesh(g, wallLow);
      m.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2); m.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
      m.castShadow = m.receiveShadow = true; m.scale.y = 0.0001; scene.add(m); return m;
    });

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5b3a26, roughness: 1 });
  const leafMats = [0x2f4a2c, 0x3b5a33, 0x263f2a, 0x46603a].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 }));
  const trees = TREES.map(([x, z], i) => {
    const g = new THREE.Group();
    const h = 2 + (i % 3) * 0.6;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.2, h, 8), trunkMat); trunk.position.y = h / 2;
    g.add(trunk);
    if (i % 3 === 0) {
      const cyp = new THREE.Mesh(new THREE.ConeGeometry(0.75, 5.2, 18), leafMats[i % 4]);
      cyp.position.y = h * 0.4 + 2.6; cyp.scale.set(1, 1, 1); g.add(cyp);
      trunk.scale.y = 0.4;
    } else {
      for (let k = 0; k < 2; k++) {
        const r = 0.95 + ((i + k) % 3) * 0.2;
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), leafMats[(i + k) % 4]);
        leaf.position.set(Math.sin(i + k * 2) * 0.35, h + 0.5 + k * 0.6, Math.cos(i * 2 + k) * 0.35);
        leaf.scale.y = 0.85;
        g.add(leaf);
      }
    }
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.position.set(x, 0, z); g.scale.setScalar(0.0001); g.rotation.y = i;
    scene.add(g);
    return g;
  });
  const shrubMat = new THREE.MeshStandardMaterial({ color: 0x34502f, roughness: 1 });
  const shrubs = [-5.2, -4, -2.8, -1.6, -0.4, 3.4, 4.6].map((x, i) => {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.5 + (i % 2) * 0.12, 16, 10), shrubMat);
    s.position.set(x, 0.4, 3.4 + (i % 2) * 0.2); s.castShadow = true; s.scale.setScalar(0.0001); scene.add(s); return s;
  });
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff1d0, emissive: 0xffc070, emissiveIntensity: 0 });
  const postMat = new THREE.MeshStandardMaterial({ color: 0x23252b, roughness: 0.5 });
  const lamps = [4.5, 6.8, 9.1, 11.4].flatMap((z) => [0.9, 2.9].map((x) => {
    const g = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 8), postMat); post.position.y = 0.4;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8), lampMat); bulb.position.y = 0.85;
    g.add(post, bulb); g.position.set(x, 0, z); g.scale.setScalar(0.0001); scene.add(g); return g;
  }));

  // night stars
  const starGeo = new THREE.BufferGeometry();
  const sp = [];
  for (let i = 0; i < 1400; i++) {
    const th = rnd() * Math.PI * 2, ph = Math.acos(rnd() * 0.9);
    sp.push(Math.sin(ph) * Math.cos(th) * 420, Math.cos(ph) * 420, Math.sin(ph) * Math.sin(th) * 420);
  }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
  scene.add(new THREE.Points(starGeo, starMat));

  // post-processing
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.8, 0.38, 0.88);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // HTML labels
  const labelEls = LABELS.map(([n, s]) => {
    const el = document.createElement('div');
    el.className = 'lbl';
    el.innerHTML = `${n}${s ? `<small>${s}</small>` : ''}`;
    labelsEl?.appendChild(el);
    return el;
  });
  const dimEls = [['12.00 m', 0, 4.9], ['9.00 m', 8.4, -2]].map(([t, x, z]) => {
    const el = document.createElement('div'); el.className = 'lbl dim'; el.textContent = t; labelsEl?.appendChild(el);
    el.dataset.x = x; el.dataset.z = z; return el;
  });

  const animated = [pin, ...gWalls, ...uWalls, ...wins, door, slab, solar, rail, rail2, lawn, path, deck, water, ...fence, ...trees, ...shrubs, ...lamps, ...hood.children];

  // ---------- update ----------
  const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
  window.addEventListener('pointermove', (e) => { mouse.x = e.clientX / innerWidth - 0.5; mouse.y = e.clientY / innerHeight - 0.5; }, { passive: true });

  let w = 0, h = 0;
  function resize() {
    const r = canvas.getBoundingClientRect();
    if (r.width === w && r.height === h) return;
    w = r.width; h = r.height;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    bloom.resolution.set(w / 2, h / 2);
    camera.aspect = w / h;
    camera.fov = (w / h < 0.9 ? 55 : 38) + (fixed !== undefined ? 4 : 0);
    camera.updateProjectionMatrix();
  }

  const tmp = new THREE.Vector3();
  const blueprint = { top: new THREE.Color(0x040816), bot: new THREE.Color(0x0b1838), ground: new THREE.Color(0x0a1633) };
  const sand = new THREE.Color(0xcfc4ad);
  let jsonShown = -1, typedShown = -1;
  const typedEl = hud?.chat.querySelector('.typed');
  const fullTyped = typedEl?.dataset.full || '';
  let heroScroll = 0;

  function update(c, time) {
    // ---- plot + pin ----
    const drop = seg(c, 0.05, 0.5);
    pin.position.y = (1 - outBounce(drop)) * 34;
    const pinOut = seg(c, 2.0, 2.4);
    pin.scale.setScalar(Math.max(0.0001, (drop > 0 ? 1 : 0) * (1 - pinOut)));
    const rp = seg(c, 0.3, 1.2);
    ripple.scale.setScalar(1 + rp * 9);
    ripple.material.opacity = drop >= 1 ? (1 - rp) * 0.9 : 0;
    plotLine.geometry.setDrawRange(0, Math.floor(plotPts.length * seg(c, 0.25, 0.95)));

    // ---- plan ----
    const plan = seg(c, 2.05, 2.75);
    planLines.geometry.setDrawRange(0, Math.floor(planPts.length * plan / 2) * 2);
    const planFade = 1 - seg(c, 3.4, 4.0);
    planLines.material.opacity = planFade;
    dims.geometry.setDrawRange(0, Math.floor(dimPts.length * seg(c, 2.5, 2.9) / 2) * 2);
    dims.material.opacity = planFade;

    // ---- blueprint → real world ----
    const real = smooth(seg(c, 2.9, 3.7));
    grid.material.opacity = 0.7 * (1 - real);
    grid.visible = real < 1;
    const day = c < 6 ? timeAt(0.12) : timeAt(seg(c, 6.05, 7.35));
    sky.material.uniforms.top.value.copy(blueprint.top).lerp(day.top, real);
    sky.material.uniforms.bottom.value.copy(blueprint.bot).lerp(day.bot, real);
    scene.fog.color.copy(sky.material.uniforms.bottom.value);
    groundMat.color.copy(blueprint.ground).lerp(sand, real);
    if (c > 6) groundMat.color.lerp(new THREE.Color(0x26252b), seg(c, 6.6, 7.3) * 0.7);
    hemi.intensity = lerp(0.25, day.hemi, real);
    hemi.color.copy(day.top).lerp(new THREE.Color(0xffffff), 0.5);
    sun.intensity = lerp(0.5, day.si, real);
    sun.color.copy(day.sun);
    const az = c < 6 ? 0.9 : lerp(0.9, -2.6, seg(c, 6.05, 7.35));
    const el = THREE.MathUtils.degToRad(Math.max(day.elev, 4) * (c < 6 ? 1 : 1) + (c < 6 ? 20 : 0));
    sun.position.set(Math.cos(az) * Math.cos(el) * 60, Math.sin(el) * 60, Math.sin(az) * Math.cos(el) * 60 + 10);
    bloom.strength = lerp(0.95, day.bloom, real);
    starMat.opacity = seg(c, 6.8, 7.3);
    hood.children.forEach((m) => { m.scale.y = Math.max(0.0001, smooth(seg(c, 3.0 + m.userData.delay * 0.6, 3.6 + m.userData.delay * 0.6))); });

    // ---- walls ----
    let wallsUp = 0;
    gWalls.forEach((m, i) => { const k = outBack(seg(c, 3.1 + i * 0.07, 3.45 + i * 0.07)); m.scale.y = Math.max(0.0001, k); if (k > 0.5) wallsUp++; });
    const sl = smooth(seg(c, 4.0, 4.3));
    slab.scale.set(Math.max(0.0001, sl), 1, Math.max(0.0001, sl));
    uWalls.forEach((m, i) => { const k = outBack(seg(c, 4.25 + i * 0.07, 4.55 + i * 0.07)); m.scale.y = Math.max(0.0001, k); if (k > 0.5) wallsUp++; });
    let opens = 0;
    wins.forEach((m, i) => {
      const a = m.userData.lvl ? 4.6 : 3.85;
      const k = outBack(seg(c, a + (i % 6) * 0.04, a + 0.2 + (i % 6) * 0.04));
      m.scale.y = Math.max(0.0001, k); if (k > 0.5) opens++;
    });
    door.scale.y = Math.max(0.0001, outBack(seg(c, 3.9, 4.1)));
    if (door.scale.y > 0.5) opens++;
    const rd = smooth(seg(c, 4.8, 5.1));
    roof.position.y = L2 + H2 + 0.16 + (1 - rd) * 14;
    roof.visible = rd > 0;
    solar.scale.setScalar(Math.max(0.0001, outBack(seg(c, 5.05, 5.25))));
    [rail, rail2].forEach((r) => { r.scale.y = Math.max(0.0001, smooth(seg(c, 4.9, 5.1))); });

    // ---- landscape ----
    const lw = smooth(seg(c, 5.05, 5.35));
    lawn.scale.set(Math.max(0.0001, lw), Math.max(0.0001, lw), 1);
    path.scale.z = Math.max(0.0001, smooth(seg(c, 5.15, 5.35)));
    path.position.z = 2.5 + 10.5 * path.scale.z / 2;
    const dk = smooth(seg(c, 5.2, 5.4));
    deck.scale.set(Math.max(0.0001, dk), 1, Math.max(0.0001, dk));
    const wt = smooth(seg(c, 5.35, 5.6));
    water.scale.set(Math.max(0.0001, wt), 1, Math.max(0.0001, wt));
    fence.forEach((m, i) => { m.scale.y = Math.max(0.0001, smooth(seg(c, 5.1 + i * 0.05, 5.3 + i * 0.05))); });
    let treesUp = 0;
    trees.forEach((g, i) => { const k = outBack(seg(c, 5.25 + i * 0.05, 5.55 + i * 0.05)); g.scale.setScalar(Math.max(0.0001, k)); if (k > 0.5) treesUp++; });
    shrubs.forEach((s, i) => s.scale.setScalar(Math.max(0.0001, outBack(seg(c, 5.4 + i * 0.03, 5.6 + i * 0.03)))));
    lamps.forEach((g, i) => g.scale.setScalar(Math.max(0.0001, outBack(seg(c, 5.6 + i * 0.03, 5.75 + i * 0.03)))));

    // ---- light ----
    glassMat.emissiveIntensity = c < 6 ? 0 : day.win;
    lampMat.emissiveIntensity = c < 6 ? 0 : day.win * 1.6;
    waterMat.emissiveIntensity = 0.15 + (c < 6 ? 0 : day.win * 0.25);

    for (const o of animated) o.visible = o.scale.x > 0.001 && o.scale.y > 0.001 && o.scale.z > 0.001;
    roof.visible = rd > 0;

    // ---- camera ----
    mouse.sx += (mouse.x - mouse.sx) * 0.05; mouse.sy += (mouse.y - mouse.sy) * 0.05;
    const drift = reduced ? 0 : 1;
    if (fixed !== undefined) {
      const a = 0.55 + time * 0.035 * drift + mouse.sx * 0.35;
      const r = 23 - heroScroll * 5;
      camera.position.set(Math.sin(a) * r, 2.4 - mouse.sy * 1.2 + heroScroll * 9, Math.cos(a) * r - 1.5);
      camera.lookAt(-2.2 + heroScroll * 0.5, 3.4 + heroScroll * 2, -1.5);
    } else {
      const cam = camAt(c);
      cam.pos.x += (mouse.sx * 3 + Math.sin(time * 0.15) * 0.8) * drift;
      cam.pos.y += (-mouse.sy * 1.5 + Math.sin(time * 0.21) * 0.3) * drift;
      camera.position.copy(cam.pos);
      camera.lookAt(cam.tgt);
    }
    if (!hud) return;

    // ---- labels ----
    const lblO = seg(c, 2.3, 2.7) * (1 - seg(c, 3.2, 3.6));
    LABELS.forEach(([, , x, z], i) => place(labelEls[i], x, 0, z, lblO));
    dimEls.forEach((elm) => place(elm, +elm.dataset.x, 0, +elm.dataset.z, seg(c, 2.7, 2.95) * (1 - seg(c, 3.2, 3.6))));

    // ---- HUD ----
    const chap = Math.min(6, Math.max(0, Math.floor(c)));
    hud.chapterNum.textContent = String(chap + 1).padStart(2, '0');
    hud.rail.forEach((li, i) => li.classList.toggle('on', i === chap));
    show(hud.geo, seg(c, 0.4, 0.6) * (1 - seg(c, 1.0, 1.15)));
    const chatO = seg(c, 1.05, 1.2) * (1 - seg(c, 2.25, 2.45));
    show(hud.chat, chatO);
    const nType = Math.floor(fullTyped.length * seg(c, 1.1, 1.5));
    if (nType !== typedShown) { typedShown = nType; typedEl.textContent = fullTyped.slice(0, nType); }
    const nJson = Math.floor(JSON_TEXT.length * seg(c, 1.5, 2.15));
    if (nJson !== jsonShown) { jsonShown = nJson; hud.json.innerHTML = highlight(JSON_TEXT.slice(0, nJson)) + (nJson < JSON_TEXT.length && nJson > 0 ? '<span class="caret"></span>' : ''); }
    show(hud.stats, seg(c, 3.05, 3.25));
    const built = seg(c, 3.1, 4.7);
    hud.stat.area.textContent = Math.round(108 * seg(c, 3.1, 3.7) + 105 * seg(c, 4.25, 4.8));
    hud.stat.walls.textContent = wallsUp;
    hud.stat.openings.textContent = opens;
    hud.stat.trees.textContent = treesUp;
    hud.stat.cost.textContent = '₹' + (built * 44 + seg(c, 4.8, 5.8) * 7.6).toFixed(1);
    const tt = seg(c, 6.05, 7.35);
    show(hud.time, seg(c, 6.0, 6.15));
    hud.timeLabel.textContent = day.name;
    const ang = Math.PI * (1 - tt);
    hud.timeSun.setAttribute('cx', (60 + Math.cos(ang) * 52).toFixed(1));
    hud.timeSun.setAttribute('cy', (58 - Math.sin(ang) * 52).toFixed(1));

    // act title cards
    const act = Math.floor(c);
    const ao = act < 7 ? Math.sin(Math.PI * clamp01((c - act) / 0.42)) : 0;
    if (act < 7 && hud.actIdx !== act) {
      hud.actIdx = act;
      hud.act.querySelector('small').textContent = ACTS[act][0];
      hud.act.querySelector('h3').innerHTML = ACTS[act][1];
    }
    hud.act.style.opacity = ao.toFixed(3);
    hud.act.style.background = `radial-gradient(ellipse at center, rgba(0,0,0,${(0.55 * ao).toFixed(3)}), rgba(0,0,0,${(0.2 * ao).toFixed(3)}))`;
    hud.act.firstElementChild.style.transform = `scale(${(1.08 - 0.08 * ao).toFixed(4)})`;
    hud.act.firstElementChild.style.letterSpacing = `${((1 - ao) * 0.08).toFixed(3)}em`;
    hud.act.firstElementChild.style.filter = `blur(${((1 - ao) * 10).toFixed(1)}px)`;
    hud.chapters.forEach((ch, i) => ch.classList.toggle('active', Math.abs(c - (i + 0.62)) < 0.42));
  }

  function place(el, x, y, z, o) {
    if (o <= 0.001) { el.style.opacity = 0; return; }
    tmp.set(x, y, z).project(camera);
    el.style.opacity = o.toFixed(3);
    el.style.transform = `translate(${((tmp.x + 1) / 2 * w).toFixed(1)}px, ${((1 - tmp.y) / 2 * h).toFixed(1)}px) translate(-50%,-50%)`;
  }
  function show(el, o) { el.style.opacity = o.toFixed(3); el.style.transform = el === hud.stats ? `translateX(-50%) translateY(${(1 - o) * 20}px)` : `translateY(${(1 - o) * 20}px)`; }

  let target = 0, cur = 0, last = performance.now(), visible = false, frame = 0;
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) loop(); }, { rootMargin: '200px' });
  io.observe(canvas);
  function loop(now = performance.now()) {
    if (!visible) { frame = 0; return; }
    if (!frame) last = now;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    cur = fixed !== undefined ? fixed : cur + (target - cur) * (1 - Math.exp(-dt * (reduced ? 30 : 4.2)));
    resize();
    update(cur, now / 1000);
    composer.render();
    frame = requestAnimationFrame(loop);
  }
  resize();
  update(fixed ?? 0, 0);
  composer.render();

  return {
    setScroll(k) { heroScroll = Math.max(0, Math.min(1, k)); },
    setTarget(c) { target = Math.max(0, Math.min(STORY_END, c)); },
    jump(c) { target = cur = c; },
    get current() { return cur; },
  };
}

function highlight(s) {
  const esc = s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return esc
    .replace(/("[^"\n]*")(\s*:)/g, '<span class="k">$1</span>$2')
    .replace(/(:\s*|\[\s*|,\s*)("[^"\n]*")/g, '$1<span class="s">$2</span>')
    .replace(/(:\s*)(\d+(?:\.\d+)?)/g, '$1<span class="n">$2</span>');
}
