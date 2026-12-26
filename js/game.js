import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/meshopt_decoder.module.js';

/* ============ Bram and the Warming Crystals ============
   Meshy #SomeonesSanta Wish #9 — thaw the frozen underground city,
   one district at a time. */

const params = new URLSearchParams(location.search);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(params.has('lowfx') ? 1 : Math.min(devicePixelRatio, 1.75));
renderer.shadowMap.enabled = !params.has('lowfx');
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b1626);
scene.fog = new THREE.Fog(0x0e1c30, 26, 62);

const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 140);
const camTarget = new THREE.Vector3();
let shake = 0;

function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

/* ---------- lights (count stays constant) ---------- */
scene.add(new THREE.HemisphereLight(0x9fc4e8, 0x2a2118, 0.85));
const moon = new THREE.DirectionalLight(0xbcd8f5, 1.5);
moon.position.set(-14, 26, 10);
moon.castShadow = true;
moon.shadow.mapSize.set(1024, 1024);
moon.shadow.camera.left = -30; moon.shadow.camera.right = 30;
moon.shadow.camera.top = 30; moon.shadow.camera.bottom = -30;
moon.shadow.bias = -0.0006;
scene.add(moon);
const ambientWarm = new THREE.AmbientLight(0xffb877, 0);

/* ---------- procedural textures ---------- */
function canvasTex(size, draw, repeat = 1) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const rnd = (() => { let s = 1234567; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();

const stoneTex = canvasTex(256, (g, s) => {
  g.fillStyle = '#5d5a55'; g.fillRect(0, 0, s, s);
  const rows = 6;
  for (let r = 0; r < rows; r++) {
    const y = r * s / rows, off = (r % 2) * 32;
    for (let x = -1; x < 5; x++) {
      const w = 58 + rnd() * 14, h = s / rows - 5;
      const tone = 78 + rnd() * 34;
      g.fillStyle = `rgb(${tone + 8},${tone + 2},${tone - 6})`;
      g.beginPath(); g.roundRect(x * 64 + off + 3, y + 3, w, h, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.08)';
      g.beginPath(); g.roundRect(x * 64 + off + 3, y + 3, w, 5, 3); g.fill();
    }
  }
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${rnd() > .5 ? '255,255,255' : '0,0,0'},${rnd() * .12})`; g.fillRect(rnd() * s, rnd() * s, 2, 2); }
}, 1.6);

const groundTex = canvasTex(512, (g, s) => {
  g.fillStyle = '#46586e'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 260; i++) {
    const x = rnd() * s, y = rnd() * s, r = 13 + rnd() * 20, tone = 62 + rnd() * 36;
    g.fillStyle = `rgb(${tone * .82},${tone * .98},${tone * 1.22})`;
    g.beginPath(); g.ellipse(x, y, r, r * .78, rnd() * 3, 0, 7); g.fill();
    g.fillStyle = 'rgba(220,240,255,.16)';
    g.beginPath(); g.ellipse(x - r * .25, y - r * .3, r * .55, r * .32, 0, 0, 7); g.fill();
  }
  for (let i = 0; i < 22; i++) {
    g.strokeStyle = `rgba(190,228,250,${.12 + rnd() * .22})`; g.lineWidth = 1 + rnd();
    let x = rnd() * s, y = rnd() * s; g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 5; k++) { x += (rnd() - .5) * 70; y += (rnd() - .5) * 70; g.lineTo(x, y); }
    g.stroke();
  }
}, 7);

const rockTex = canvasTex(512, (g, s) => {
  g.fillStyle = '#2c3648'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 130; i++) {
    const x = rnd() * s, y = rnd() * s, r = 26 + rnd() * 80, tone = 36 + rnd() * 30;
    g.fillStyle = `rgba(${tone},${tone + 8},${tone + 20},.75)`;
    g.beginPath();
    for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2, rr = r * (.6 + rnd() * .6); const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr; k ? g.lineTo(px, py) : g.moveTo(px, py); }
    g.closePath(); g.fill();
  }
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(170,215,245,${.1 + rnd() * .3})`; g.fillRect(rnd() * s, rnd() * s, 2, 6 + rnd() * 22); }
}, 10);

let _glowTex = null;
function glowTexture() {
  if (_glowTex) return _glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(.35, 'rgba(255,220,170,.55)'); grad.addColorStop(1, 'rgba(255,200,130,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  _glowTex = new THREE.CanvasTexture(c); return _glowTex;
}

/* ---------- materials ---------- */
const M = {
  stone: new THREE.MeshStandardMaterial({ map: stoneTex, roughness: .95 }),
  stoneDark: new THREE.MeshStandardMaterial({ map: stoneTex, color: 0x9a938a, roughness: .95 }),
  roof: new THREE.MeshStandardMaterial({ color: 0x6e3b2a, roughness: .9 }),
  roofTeal: new THREE.MeshStandardMaterial({ color: 0x2e5a5e, roughness: .85 }),
  snow: new THREE.MeshStandardMaterial({ color: 0xeaf4fb, roughness: .65 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x5d3d24, roughness: .9 }),
  ice: new THREE.MeshPhysicalMaterial({ color: 0xaadcf2, transparent: true, opacity: .26, roughness: .15, metalness: 0, depthWrite: false }),
  iceSolid: new THREE.MeshStandardMaterial({ color: 0x9fd0ea, transparent: true, opacity: .8, roughness: .3, emissive: 0x1c3d55 }),
  windowOff: new THREE.MeshStandardMaterial({ color: 0x22344a, roughness: .3, emissive: 0x0a1626 }),
  crystalGlow: new THREE.MeshStandardMaterial({ color: 0xffa63d, emissive: 0xff8c1a, emissiveIntensity: 2.2, roughness: .25 }),
};

/* ---------- map constants ---------- */
const WORLD_R = 25;
const DISTRICTS = 6;
const SECTOR = Math.PI * 2 / DISTRICTS;
const SECTOR_HALF = SECTOR / 2;
const PLAZA_R = 8;
const districtAngle = i => i / DISTRICTS * Math.PI * 2 + .32;
const ARC_START = districtAngle(0) - SECTOR_HALF;
const RIVER_IN = 10.5, RIVER_OUT = 12.2;
const BRIDGE_HALF_ANGLE = .13;

/* ---------- world ---------- */
const colliders = []; // {x,z,r}
const ground = new THREE.Mesh(new THREE.CircleGeometry(WORLD_R + 3, 64),
  new THREE.MeshStandardMaterial({ map: groundTex, roughness: .55, color: 0xcfe2f2 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

const wall = new THREE.Mesh(new THREE.CylinderGeometry(WORLD_R + 4.5, WORLD_R + 6, 26, 48, 1, true),
  new THREE.MeshStandardMaterial({ map: rockTex, side: THREE.BackSide, roughness: 1 }));
wall.position.y = 11; scene.add(wall);

const stalMat = new THREE.MeshStandardMaterial({ color: 0x3d4c63, roughness: 1, flatShading: true });
const dummy = new THREE.Object3D();
function instanced(geo, mat, count, place, shadow = false) {
  const im = new THREE.InstancedMesh(geo, mat, count);
  for (let i = 0; i < count; i++) { place(i); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); }
  im.castShadow = im.receiveShadow = shadow;
  scene.add(im); return im;
}
instanced(new THREE.ConeGeometry(1, 1, 6), stalMat, 90, () => {
  const a = rnd() * Math.PI * 2, r = WORLD_R - 1 + rnd() * 6, h = 2.5 + rnd() * 6;
  dummy.position.set(Math.cos(a) * r, 19 - h / 2 + rnd() * 3, Math.sin(a) * r);
  dummy.rotation.set(Math.PI, 0, (rnd() - .5) * .25);
  dummy.scale.set(.5 + rnd() * 1.1, h, .5 + rnd() * 1.1);
});
instanced(new THREE.DodecahedronGeometry(1, 0), stalMat, 46, () => {
  const a = rnd() * Math.PI * 2, r = WORLD_R + .6 + rnd() * 2.4, sc = .7 + rnd() * 1.7;
  dummy.position.set(Math.cos(a) * r, sc * .35, Math.sin(a) * r);
  dummy.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
  dummy.scale.setScalar(sc);
}, true);
const caveCrystalMat = new THREE.MeshStandardMaterial({ color: 0x6fc3e8, emissive: 0x2a7ab0, emissiveIntensity: 1.1, roughness: .2, flatShading: true });
instanced(new THREE.ConeGeometry(1, 1, 5), caveCrystalMat, 26, () => {
  const a = rnd() * Math.PI * 2, r = WORLD_R - 2.5 + rnd() * 3.5, h = .8 + rnd() * 2.2;
  dummy.position.set(Math.cos(a) * r, h / 2 - .1, Math.sin(a) * r);
  dummy.rotation.set((rnd() - .5) * .7, 0, (rnd() - .5) * .7);
  dummy.scale.set(.22 + rnd() * .3, h, .22 + rnd() * .3);
});

/* ---------- houses ---------- */
const houses = []; // {group, windows:[mat], district}
function makeHouse(w, h, d, roofMat) {
  const g = new THREE.Group();
  const walls = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M.stone);
  walls.position.y = h / 2; walls.castShadow = walls.receiveShadow = true; g.add(walls);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * .78, h * .72, 4), roofMat);
  roof.position.y = h + h * .36; roof.rotation.y = Math.PI / 4;
  roof.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
  roof.castShadow = true; g.add(roof);
  const snowCap = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * .5, h * .44, 4), M.snow);
  snowCap.position.y = h + h * .55; snowCap.rotation.y = Math.PI / 4;
  snowCap.scale.copy(roof.scale); g.add(snowCap);
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(.42, 1.1, .42), M.stoneDark);
  chimney.position.set(w * .26, h + h * .42, 0); chimney.castShadow = true; g.add(chimney);
  const door = new THREE.Mesh(new THREE.BoxGeometry(.72, 1.25, .08), M.wood);
  door.position.set(0, .63, d / 2 + .03); g.add(door);
  const doorArch = new THREE.Mesh(new THREE.TorusGeometry(.42, .09, 8, 14, Math.PI), M.stoneDark);
  doorArch.position.set(0, 1.25, d / 2 + .04); g.add(doorArch);
  const winMats = [];
  const winGeo = new THREE.PlaneGeometry(.52, .66);
  const frameGeo = new THREE.BoxGeometry(.64, .78, .06);
  [[-w * .3, h * .62, d / 2 + .02, 0], [w * .3, h * .62, d / 2 + .02, 0],
   [-w * .3, h * .3, d / 2 + .02, 0], [w / 2 + .02, h * .55, 0, Math.PI / 2], [-w / 2 - .02, h * .55, 0, -Math.PI / 2]
  ].forEach(([x, y, z, ry]) => {
    const frame = new THREE.Mesh(frameGeo, M.wood);
    frame.position.set(x, y, z); frame.rotation.y = ry; g.add(frame);
    const wm = M.windowOff.clone(); winMats.push(wm);
    const win = new THREE.Mesh(winGeo, wm);
    win.position.set(x, y, z); win.rotation.y = ry;
    win.translateZ(.045); g.add(win);
    const ic = new THREE.Mesh(new THREE.ConeGeometry(.07, .5 + rnd() * .4, 5), M.iceSolid);
    ic.position.set(x + (rnd() - .5) * .4, h - .25, z); ic.rotation.x = Math.PI; ic.translateZ(.1);
    ic.name = 'icicle'; g.add(ic);
  });
  const shell = new THREE.Mesh(new THREE.BoxGeometry(w + .5, h + h * .7, d + .5), M.ice.clone());
  shell.position.y = (h + h * .7) / 2 - .1; shell.name = 'shell'; g.add(shell);
  return { group: g, windows: winMats, shell };
}

/* ---------- level objects ---------- */
const nodes = [];
const treasures = [];
const walls = [];
const wisps = [];
const shardPool = [];
const branches = [];
let centralCrystal = null, centralLight = null, centralShell = null;
let river = null, bridge = null, brazier = null, altar = null, branchGroup = null;
let cupTr = null, chestTr = null;

const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const modelCache = {};
async function loadModel(name) {
  if (!modelCache[name]) modelCache[name] = await loader.loadAsync(`models/${name}.glb`);
  return modelCache[name].scene.clone(true);
}
async function loadCharacter() {
  if (!modelCache.charactor) modelCache.charactor = await loader.loadAsync('models/charactor.glb');
  return modelCache.charactor;
}
function fitHeight(obj, targetH) {
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  const s = targetH / size.y; obj.scale.setScalar(s);
  const b2 = new THREE.Box3().setFromObject(obj);
  obj.position.y -= b2.min.y;
  obj.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return obj;
}

/* ---------- sector walls ---------- */
function buildWalls() {
  const r0 = 8.4, r1 = 23.4;
  const len = r1 - r0, mid = (r0 + r1) / 2;
  for (let j = 0; j < DISTRICTS; j++) {
    const a = ARC_START + j * SECTOR;
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0xbfe3f2, transparent: true, opacity: .22, roughness: .12, metalness: 0,
      emissive: 0x2a6a90, emissiveIntensity: .28, depthWrite: false, side: THREE.DoubleSide,
    });
    const group = new THREE.Group();
    const pane = new THREE.Mesh(new THREE.BoxGeometry(len, 3.2, .45), mat);
    pane.position.set(Math.cos(a) * mid, 1.6, Math.sin(a) * mid);
    pane.rotation.y = -a;
    group.add(pane);
    const frostLine = new THREE.Mesh(new THREE.BoxGeometry(len, .1, .62),
      new THREE.MeshBasicMaterial({ color: 0xdff4ff, transparent: true, opacity: .55, depthWrite: false }));
    frostLine.position.set(Math.cos(a) * mid, 3.18, Math.sin(a) * mid);
    frostLine.rotation.y = -a;
    group.add(frostLine);
    scene.add(group);
    walls.push({ group, mat, meltT: 0, target: 0 });
  }
}

/* ---------- river + ice bridge ---------- */
function buildRiverAndBridge() {
  const a = districtAngle(1);
  river = new THREE.Mesh(
    new THREE.RingGeometry(RIVER_IN, RIVER_OUT, 64, 1, -(a + SECTOR_HALF), SECTOR),
    new THREE.MeshStandardMaterial({ color: 0x123a55, emissive: 0x0b2a42, emissiveIntensity: .5, roughness: .15, metalness: .35, transparent: true, opacity: .94, side: THREE.DoubleSide })
  );
  river.rotation.x = -Math.PI / 2;
  river.position.y = .06;
  scene.add(river);

  const cx = Math.cos(a) * 11.35, cz = Math.sin(a) * 11.35;
  const group = new THREE.Group();
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.6, .26, 4.0), M.wood);
  deck.position.set(cx, .2, cz); deck.rotation.y = Math.PI / 2 - a;
  deck.receiveShadow = true; group.add(deck);
  const railMat = new THREE.MeshStandardMaterial({ color: 0xffb45e, emissive: 0xff8c1a, emissiveIntensity: .15, roughness: .3 });
  const postGeo = new THREE.CylinderGeometry(.06, .08, .85, 6);
  const tan = { x: -Math.sin(a), z: Math.cos(a) };
  for (const rr of [9.7, 13.0]) {
    for (const side of [-1.07, 1.07]) {
      const px = Math.cos(a) * rr + tan.x * side, pz = Math.sin(a) * rr + tan.z * side;
      const post = new THREE.Mesh(postGeo, M.wood);
      post.position.set(px, .6, pz); group.add(post);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(.12, 8, 6), railMat);
      lamp.position.set(px, 1.06, pz); group.add(lamp);
    }
  }
  const shell = new THREE.Mesh(new THREE.BoxGeometry(2.9, .55, 4.2), M.ice.clone());
  shell.position.set(cx, .55, cz); shell.rotation.y = Math.PI / 2 - a; group.add(shell);
  const sx = Math.cos(a) * 9.45, sz = Math.sin(a) * 9.45;
  const socket = new THREE.Mesh(new THREE.OctahedronGeometry(.32), M.crystalGlow.clone());
  socket.scale.y = 1.6; socket.position.set(sx, .62, sz); group.add(socket);
  const tip = new THREE.Mesh(new THREE.OctahedronGeometry(.22), M.crystalGlow.clone());
  tip.scale.y = 1.5; tip.position.set(sx, .62, sz); tip.visible = false; group.add(tip);
  const tipGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffc478, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending }));
  tipGlow.scale.setScalar(1.8); tipGlow.position.set(sx, .8, sz); tipGlow.visible = false; group.add(tipGlow);
  scene.add(group);
  bridge = { group, shell, socket, tip, tipGlow, railMat, x: cx, z: cz, sx, sz, thawed: false, thawT: 0 };
}

/* ---------- brazier, altar, crystal branches ---------- */
function buildLevelProps() {
  const ba = districtAngle(3) - .38, br = 16.6;
  const brazierGroup = new THREE.Group();
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(.72, .48, .85, 8), M.stoneDark);
  bowl.position.y = .42; bowl.castShadow = true; brazierGroup.add(bowl);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(.66, .09, 6, 12), M.stone);
  rim.rotation.x = Math.PI / 2; rim.position.y = .84; brazierGroup.add(rim);
  const coreMat = new THREE.MeshStandardMaterial({ color: 0x7a3a1c, emissive: 0xff6a1a, emissiveIntensity: .15, roughness: .4 });
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(.28), coreMat);
  core.scale.y = 1.5; core.position.y = 1.0; brazierGroup.add(core);
  const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xff8c3a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  flame.scale.setScalar(2.2); flame.position.y = 1.45; brazierGroup.add(flame);
  const bx = Math.cos(ba) * br, bz = Math.sin(ba) * br;
  brazierGroup.position.set(bx, 0, bz); scene.add(brazierGroup);
  brazier = { group: brazierGroup, flame, coreMat, x: bx, z: bz, lit: false };

  const aa = districtAngle(4), ar = 6.0;
  const ax = Math.cos(aa) * ar, az = Math.sin(aa) * ar;
  const altarGroup = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(.95, 1.15, .45, 12), M.stoneDark);
  base.position.y = .22; base.receiveShadow = true; altarGroup.add(base);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.62, .08, 6, 16), M.crystalGlow.clone());
  ring.rotation.x = Math.PI / 2; ring.position.y = .52; altarGroup.add(ring);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(.42, .62, 9, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffc478, transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.y = 4.8; beam.visible = false; altarGroup.add(beam);
  altarGroup.position.set(ax, 0, az); scene.add(altarGroup);
  altar = { group: altarGroup, beam, x: ax, z: az };

  branchGroup = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const ang = .7 + i * Math.PI / 2, r = 4.7;
    const x = Math.cos(ang) * r, z = Math.sin(ang) * r;
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(.38, .52, .32, 8), M.stoneDark);
    ped.position.set(x, .16, z); branchGroup.add(ped);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffa63d, emissive: 0x8a4a12, emissiveIntensity: .35, roughness: .25, flatShading: true });
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(.5, 0), mat);
    crystal.scale.y = 2.1; crystal.position.set(x, 1.15, z); branchGroup.add(crystal);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffc478, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.setScalar(2.4); glow.position.set(x, 1.2, z); branchGroup.add(glow);
    branches.push({ idx: i, x, z, mesh: crystal, mat, glow, baseY: 1.15, lit: false, flash: 0 });
  }
  branchGroup.visible = false; scene.add(branchGroup);
}

/* ---------- city ---------- */
async function buildCity() {
  const cc = fitHeight(await loadModel('crystal'), 5.6);
  centralCrystal = new THREE.Group(); centralCrystal.add(cc); scene.add(centralCrystal);
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.9, .55, 24), M.stoneDark);
  plinth.position.y = .27; plinth.receiveShadow = plinth.castShadow = true; scene.add(plinth);
  cc.position.y += .5;
  centralShell = new THREE.Mesh(new THREE.ConeGeometry(2.3, 6.4, 9), M.ice.clone());
  centralShell.position.y = 3.4; scene.add(centralShell);
  centralLight = new THREE.PointLight(0xffa63d, 6, 20, 1.6);
  centralLight.position.set(0, 3.4, 0); scene.add(centralLight);
  colliders.push({ x: 0, z: 0, r: 2.9 });

  buildWalls();
  buildRiverAndBridge();
  buildLevelProps();

  const lampProto = await loadModel('lamp');
  for (let i = 0; i < DISTRICTS; i++) {
    const a = districtAngle(i);
    const nx = Math.cos(a) * 13.5, nz = Math.sin(a) * 13.5;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(6.9, 36),
      new THREE.MeshBasicMaterial({ color: 0x9fd4f0, transparent: true, opacity: .2, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2; disc.position.set(nx, .03, nz); scene.add(disc);
    const lamp = fitHeight(lampProto.clone(true), 3.4);
    lamp.position.set(nx, 0, nz); scene.add(lamp);
    const shell = new THREE.Mesh(new THREE.ConeGeometry(.85, 3.9, 8), M.ice.clone());
    shell.position.set(nx, 1.95, nz); scene.add(shell);
    const light = new THREE.PointLight(0xffb45e, 0, 15, 1.7);
    light.position.set(nx, 3.1, nz); scene.add(light);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(), color: 0xffc478, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.setScalar(4.6); glow.position.set(nx, 3.15, nz); scene.add(glow);
    const socket = new THREE.Mesh(new THREE.OctahedronGeometry(.34), M.crystalGlow.clone());
    socket.position.set(nx + Math.cos(a + 1.57) * 1.15, .55, nz + Math.sin(a + 1.57) * 1.15);
    socket.scale.y = 1.7; socket.visible = false; scene.add(socket);
    colliders.push({ x: nx, z: nz, r: .55 });
    const node = { i, x: nx, z: nz, angle: a, thawed: false, disc, shell, light, glow, socket, houses: [], thawT: 0 };
    nodes.push(node);
    for (let k = 0; k < 2; k++) {
      const ha = a + (k ? .30 : -.30);
      const hr = 19.6 + (k ? 1.2 : -0.6);
      const hx = Math.cos(ha) * hr, hz = Math.sin(ha) * hr;
      const house = makeHouse(3.1 + rnd() * .9, 2.5 + rnd() * .8, 3 + rnd() * .8, k ? M.roofTeal : M.roof);
      house.group.position.set(hx, 0, hz);
      house.group.lookAt(0, 0, 0);
      scene.add(house.group);
      house.district = i; houses.push(house); node.houses.push(house);
      colliders.push({ x: hx, z: hz, r: 2.35 });
    }
  }

  const tDefs = [
    { model: 'treasure', key: 'treasure', district: 1, h: 1.7, name: 'Festive Treasure Chest', zh: '节日宝藏箱' },
    { model: 'red_cup', key: 'cup', district: 4, h: 1.25, name: 'Cocoa of Celebration', zh: '庆典可可杯' },
  ];
  for (const def of tDefs) {
    const a = districtAngle(def.district) + .40;
    const x = Math.cos(a) * 16.4, z = Math.sin(a) * 16.4;
    const obj = fitHeight(await loadModel(def.model), def.h);
    obj.position.set(x, 0, z); obj.rotation.y = -a + Math.PI / 2; scene.add(obj);
    const shell = new THREE.Mesh(new THREE.SphereGeometry(1.35, 18, 14), M.ice.clone());
    shell.scale.y = .82; shell.position.set(x, .95, z); scene.add(shell);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(), color: 0xffd9a0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.setScalar(3.4); glow.position.set(x, 1.2, z); scene.add(glow);
    let collider = null;
    if (def.key !== 'cup') { collider = { x, z, r: 1.15 }; colliders.push(collider); }
    const tr = { ...def, x, z, obj, shell, glow, freed: false, collected: false, kept: false,
      baseY: obj.position.y, baseScale: obj.scale.clone(), baseRotY: obj.rotation.y, collider };
    treasures.push(tr);
    if (def.key === 'cup') cupTr = tr; else chestTr = tr;
  }
}

/* ---------- shard pool ---------- */
function buildShardPool() {
  const geo = new THREE.OctahedronGeometry(.3);
  for (let i = 0; i < 8; i++) {
    const mesh = new THREE.Mesh(geo, M.crystalGlow.clone());
    mesh.scale.y = 1.8; mesh.visible = false; scene.add(mesh);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(), color: 0xffb45e, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.setScalar(1.7); glow.visible = false; scene.add(glow);
    shardPool.push({ x: 0, z: 0, mesh, glow, taken: true, active: false, phase: rnd() * 6 });
  }
}
function spawnShardAt(x, z) {
  const s = shardPool.find(v => !v.active);
  if (!s) return null;
  for (let k = 0; k < 10; k++) {
    if (!colliders.some(c => Math.hypot(c.x - x, c.z - z) < c.r + .45)) break;
    const a = rnd() * Math.PI * 2, d = 1.4 + rnd() * 2;
    x += Math.cos(a) * d; z += Math.sin(a) * d;
  }
  s.x = x; s.z = z; s.active = true; s.taken = false;
  s.mesh.visible = true; s.glow.visible = true;
  s.mesh.position.set(x, .75, z); s.glow.position.set(x, .75, z);
  return s;
}
function clearShards() {
  for (const s of shardPool) {
    s.active = false; s.taken = true;
    s.mesh.visible = false; s.glow.visible = false;
  }
}
function activeShardCount() { return shardPool.filter(s => s.active && !s.taken).length; }

/* ---------- wisps ---------- */
function buildWisps() {
  for (let i = 0; i < 3; i++) {
    const group = new THREE.Group();
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(.36),
      new THREE.MeshStandardMaterial({ color: 0xbfe3f2, emissive: 0x5fb6e8, emissiveIntensity: 2.2, roughness: .2, flatShading: true }));
    group.add(core);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(), color: 0x9fdcff, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.setScalar(2.2); group.add(glow);
    group.visible = false; scene.add(group);
    wisps.push({ group, core, glow, active: false, x: 0, z: 0, mode: 'patrol', target: 1,
      patrol: [], retreat: 0, baseY: 1.4, chime: 0 });
  }
}

/* ---------- snow / ice dust ---------- */
const SNOW_N = 900;
const snowPos = new Float32Array(SNOW_N * 3);
for (let i = 0; i < SNOW_N; i++) {
  snowPos[i * 3] = (rnd() - .5) * 58; snowPos[i * 3 + 1] = rnd() * 20; snowPos[i * 3 + 2] = (rnd() - .5) * 58;
}
const snowGeo = new THREE.BufferGeometry();
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({
  color: 0xd8ecfa, size: .16, map: glowTexture(), transparent: true, opacity: .8, depthWrite: false }));
scene.add(snow);

/* ---------- burst particles ---------- */
const bursts = [];
function burst(x, y, z, color = 0xffc478, n = 70, speed = 4.5, life = 1.15, size = .16) {
  const pos = new Float32Array(n * 3), vel = [];
  for (let i = 0; i < n; i++) {
    pos.set([x, y, z], i * 3);
    const a = rnd() * Math.PI * 2, up = rnd() * .95 + .25, sp = speed * (.35 + rnd() * .85);
    vel.push([Math.cos(a) * sp, up * speed * .75, Math.sin(a) * sp]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({
    color, size, map: glowTexture(), transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(pts);
  bursts.push({ pts, vel, t: 0, life });
}
function updateBursts(dt) {
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i]; b.t += dt;
    const p = b.pts.geometry.attributes.position;
    for (let k = 0; k < b.vel.length; k++) {
      b.vel[k][1] -= 5.2 * dt;
      p.array[k * 3] += b.vel[k][0] * dt;
      p.array[k * 3 + 1] += b.vel[k][1] * dt;
      p.array[k * 3 + 2] += b.vel[k][2] * dt;
      if (p.array[k * 3 + 1] < .05) p.array[k * 3 + 1] = .05;
    }
    p.needsUpdate = true;
    b.pts.material.opacity = Math.max(0, 1 - b.t / b.life);
    if (b.t >= b.life) { scene.remove(b.pts); b.pts.geometry.dispose(); bursts.splice(i, 1); }
  }
}

/* ---------- player (Bram + staff) ---------- */
const player = { group: new THREE.Group(), body: null, staff: null, pos: new THREE.Vector3(0, 0, 8.5),
  heading: Math.PI, moving: false, moveMag: 0, mixer: null, actions: {}, currentAction: null, actionLock: 0, invuln: 0 };
function setAction(name, fade = .22) {
  const next = player.actions[name];
  if (!next || player.currentAction === next) return;
  next.reset(); next.setLoop(THREE.LoopRepeat); next.enabled = true;
  if (player.currentAction) player.currentAction.crossFadeTo(next, fade, false);
  next.play();
  player.currentAction = next;
}
function playOnce(name) {
  const next = player.actions[name];
  if (!next) return;
  next.reset(); next.setLoop(THREE.LoopOnce); next.clampWhenFinished = true; next.enabled = true;
  if (player.currentAction && player.currentAction !== next) player.currentAction.crossFadeTo(next, .12, false);
  next.play();
  player.currentAction = next;
  player.actionLock = next.getClip().duration;
}
const STAFF_TUNE = { x: -0.21, y: -0.7, z: -0.35, rx: 0.62, rz: -0.2, s: 0.82 };
function applyStaffTune() {
  if (!player.staff) return;
  player.staff.position.set(STAFF_TUNE.x, STAFF_TUNE.y, STAFF_TUNE.z);
  player.staff.rotation.set(STAFF_TUNE.rx, 0, STAFF_TUNE.rz);
  player.staff.scale.setScalar((player.staffBaseScale || 1) * STAFF_TUNE.s);
}
async function buildPlayer() {
  const gltf = await loadCharacter();
  const bram = fitHeight(gltf.scene, 1.58);
  bram.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  player.body = new THREE.Group(); player.body.add(bram); player.group.add(player.body);
  player.mixer = new THREE.AnimationMixer(bram);
  for (const clip of gltf.animations) player.actions[clip.name] = player.mixer.clipAction(clip);
  setAction('Idle', 0);
  const staff = fitHeight(await loadModel('staff'), 1.78);
  player.staff = new THREE.Group(); player.staff.add(staff);
  const hand = bram.getObjectByName('HandL');
  const inv = 1 / bram.scale.x;
  player.staffBaseScale = inv;
  applyStaffTune();
  hand.add(player.staff);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(.62, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .34, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = .02; player.group.add(shadow);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), color: 0xffb45e, transparent: true, opacity: .5, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.setScalar(2.1); halo.position.set(0, 1.62, 0); player.staff.add(halo);
  const lampLight = new THREE.PointLight(0xffa63d, 7, 8.5, 1.8);
  lampLight.position.set(0, 1.65, 0); player.staff.add(lampLight);
  player.group.position.copy(player.pos);
  player.group.rotation.y = player.heading;
  scene.add(player.group);
}

/* ---------- audio (WebAudio synth) ---------- */
const AudioFX = {
  ctx: null, muted: false, master: null,
  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = .8;
    this.master.connect(this.ctx.destination);
    this.wind();
  },
  tone(freq, dur, { type = 'sine', vol = .2, slide = 0, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + .015);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + .05);
  },
  noise(dur, { vol = .2, freq = 1800, q = .8, delay = 0, sweep = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const len = Math.max(1, this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(60, freq + sweep), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    src.connect(f).connect(g).connect(this.master); src.start(t);
  },
  wind() {
    const len = this.ctx.sampleRate * 3;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0); let v = 0;
    for (let i = 0; i < len; i++) { v = v * .98 + (Math.random() * 2 - 1) * .02; d[i] = v * 6; }
    const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
    const g = this.ctx.createGain(); g.gain.value = .05;
    const lfo = this.ctx.createOscillator(); lfo.frequency.value = .07;
    const lfoG = this.ctx.createGain(); lfoG.gain.value = .025;
    lfo.connect(lfoG).connect(g.gain);
    src.connect(f).connect(g).connect(this.master); src.start(); lfo.start();
  },
  pickup() { this.tone(1180, .22, { vol: .14 }); this.tone(1760, .3, { vol: .1, delay: .06 }); },
  crack() { this.noise(.5, { vol: .3, freq: 2600, q: .6, sweep: -1900 }); this.noise(.8, { vol: .16, freq: 900, sweep: -500, delay: .08 }); },
  thaw() {
    this.crack();
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, .9, { vol: .11, delay: .12 + i * .11, type: 'triangle' }));
    this.tone(1318, 1.3, { vol: .07, delay: .55 });
  },
  treasure() { [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, .8, { vol: .13, delay: i * .1, type: 'triangle' })); },
  denied() { this.tone(220, .25, { vol: .12, type: 'triangle', slide: -60 }); },
  bell() {
    [0, .9, 1.8].forEach(dl => {
      this.tone(392, 2.6, { vol: .22, delay: dl });
      this.tone(587, 1.8, { vol: .1, delay: dl });
      this.tone(1175, 1.1, { vol: .05, delay: dl });
    });
  },
  step() { this.noise(.07, { vol: .045, freq: 500, q: .5 }); },
  bridge() { this.noise(.35, { vol: .16, freq: 320, q: .7 }); this.tone(392, .5, { type: 'triangle', vol: .1, delay: .1 }); },
  brazier() { this.noise(.6, { vol: .18, freq: 700, q: .5, sweep: 400 }); this.tone(330, .7, { type: 'sawtooth', vol: .06, delay: .1 }); },
  windGust() { this.noise(2.4, { vol: .17, freq: 520, q: .4, sweep: -260 }); },
  wispHit() { this.noise(.35, { vol: .18, freq: 2400, q: .6, sweep: -1400 }); this.tone(740, .45, { type: 'triangle', vol: .13, slide: -380 }); },
  wispChime() { this.tone(1568, .3, { vol: .05, type: 'sine' }); },
  cup() { this.tone(660, .2, { vol: .1, type: 'triangle' }); this.tone(990, .3, { vol: .08, type: 'triangle', delay: .08 }); },
  cupDrop() { this.noise(.3, { vol: .16, freq: 420, q: .6 }); this.tone(260, .3, { type: 'triangle', vol: .1, slide: -80 }); },
  branch(step) { this.tone([523, 659, 784, 1047][step % 4], .8, { type: 'triangle', vol: .16 }); },
  levelClear(stars) {
    this.thaw();
    for (let i = 0; i < stars; i++) this.tone(880 + i * 220, .35, { delay: .7 + i * .16, vol: .1, type: 'triangle' });
  },
};

/* ---------- levels ---------- */
const LEVELS = [
  { id: 0, district: 0, nameEn: 'First Light', nameZh: '第一盏灯', timeLimit: 75, starTime: 45,
    goalEn: 'Place a warming crystal at the frozen lamp.', goalZh: '把暖晶安放到冰封路灯上。',
    tipEn: 'Move with WASD or the joystick. Shards are picked up automatically.', tipZh: 'WASD 或摇杆移动，靠近碎片自动拾取。',
    star3En: 'Clear without a safety shard', star3Zh: '全程不使用保底碎片',
    shards: [{ r: 5.3, da: .18 }, { r: 11.6, da: -.3 }] },
  { id: 1, district: 1, nameEn: 'The Frozen Bridge', nameZh: '冰封之桥', timeLimit: 90, starTime: 60,
    goalEn: 'Free the ice bridge, cross the river and light the lamp.', goalZh: '解冻冰桥，过河点亮路灯。',
    tipEn: 'The river is deadly cold — only the bridge is safe.', tipZh: '地下河冰冷刺骨，只有桥面可以通行。',
    star3En: 'Open the festive chest', star3Zh: '打开节日宝藏箱',
    shards: [{ r: 8.7, da: -.3 }, { r: 16.6, da: .3 }, { r: 5.4, da: -.1 }] },
  { id: 2, district: 2, nameEn: 'Frost Wisps', nameZh: '冰灵巡逻', timeLimit: 90, starTime: 60, wisps: 2, cold: true,
    goalEn: 'Venture deep for a shard while frost wisps patrol.', goalZh: '深入冰灵巡逻的街区取回暖晶。',
    tipEn: 'Warmth drains outside the lamp glow. Bring the shard back before it hits zero.', tipZh: '离开暖光体温会下降，冻僵前把暖晶带回路灯。',
    star3En: 'Never touched by a frost wisp', star3Zh: '全程不被冰灵碰到',
    shards: [{ r: 16.8, da: -.45 }, { r: 18.5, da: .45 }] },
  { id: 3, district: 3, nameEn: 'Two Flames', nameZh: '双生火焰', timeLimit: 105, starTime: 70, cold: true, wind: true,
    goalEn: 'Light both the lamp and the brazier with the last two shards.', goalZh: '用两枚暖晶点亮路灯和火盆。',
    tipEn: 'Both flames need a shard. Brace against the gusts of cold wind.', tipZh: '两个节点各需一枚暖晶，逆风走位要稳住。',
    star3En: 'Warmth never reached zero', star3Zh: '寒气从未归零',
    shards: [{ r: 17.4, da: -.42 }, { r: 18.2, da: .42 }] },
  { id: 4, district: 4, nameEn: 'Cocoa Escort', nameZh: '护送可可', timeLimit: 105, starTime: 70, wisps: 3, cold: true,
    goalEn: 'Light the lamp, then carry the cocoa cup to the central altar.', goalZh: '点亮路灯，再把可可杯送回中央祭坛。',
    tipEn: 'Pick up the cup with E. It slows you down, and a wisp hit makes you drop it.', tipZh: '按 E 抱起杯子会减速，被冰灵撞到会掉落。',
    star3En: 'The cocoa cup never fell', star3Zh: '可可杯从未掉落',
    shards: [{ r: 15.8, da: .25 }, { r: 5.4, da: .2 }] },
  { id: 5, district: 5, nameEn: 'The Crystal Tree', nameZh: '水晶树', timeLimit: 90, starTime: 60, wisps: 1, cold: true,
    goalEn: 'Light the last lamp, then repeat the crystal song in the plaza.', goalZh: '点亮最后一盏路灯，回中央复现水晶之歌。',
    tipEn: 'Watch the four branches flash, then repeat their order.', tipZh: '记住四根枝干水晶亮起的顺序，再按顺序点亮。',
    star3En: 'Light the branches in one perfect sequence', star3Zh: '音序一次全对',
    shards: [{ r: 15.5, da: -.25 }, { r: 6.0, da: .1 }] },
];

/* ---------- save ---------- */
const SAVE_KEY = 'bram-level-save-v1';
function defaultSave() { return { unlocked: 1, stars: {}, treasures: { treasure: false, cup: false } }; }
function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      return {
        unlocked: Math.max(1, Math.min(DISTRICTS, (s.unlocked | 0) || 1)),
        stars: s.stars && typeof s.stars === 'object' ? s.stars : {},
        treasures: { treasure: !!(s.treasures && s.treasures.treasure), cup: !!(s.treasures && s.treasures.cup) },
      };
    }
  } catch (e) { /* storage may be unavailable */ }
  return defaultSave();
}
let save = loadSave();
function writeSave() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ } }
function totalStars() { return Object.values(save.stars).reduce((a, b) => a + (b || 0), 0); }
function atlasCount() { return (save.treasures.treasure ? 1 : 0) + (save.treasures.cup ? 1 : 0); }
function gradeFor(total) { return total >= 16 ? 'S' : total >= 12 ? 'A' : total >= 8 ? 'B' : 'C'; }

const ATLAS = [
  { key: 'treasure', icon: '♛', name: 'Festive Treasure Chest', zh: '节日宝藏箱',
    story: 'A chest of festival keepsakes, frozen since the first snowfall. 初雪那天被封存的节日宝箱。' },
  { key: 'cup', icon: '☕', name: 'Cocoa of Celebration', zh: '庆典可可杯',
    story: 'Still warm under the ice — enough cocoa for the whole city. 冰下依旧温热，够整座城分享的庆典可可。' },
];

/* ---------- game state ---------- */
const state = {
  phase: 'loading', // loading | ready | intro | playing | complete | failed | tune
  level: 0, shards: 0, elapsed: 0, timeLeft: 0, cold: 100, coldEmpty: false,
  hit: false, usedPity: false, cupCarrying: false, cupDropped: false, cupDelivered: false,
  sequencePerfect: true, pendingComplete: false, frozenTime: false, finale: false, paused: false,
  windTimer: 12, windGust: 0, windDir: 0, shownTime: -1,
  seq: { active: false, demo: false, t: 0, lastStep: -1, order: [0, 1, 2, 3], progress: 0, done: false },
};


/* ---------- DOM ---------- */
const $ = id => document.getElementById(id);
const els = {
  hud: $('hud'), level: $('hud-level'), shards: $('hud-shards'), stars: $('hud-stars'),
  time: $('hud-time'), timerBox: document.querySelector('.timer'), objective: $('objective'),
  coldbar: $('coldbar'), coldfill: $('coldfill'), wind: $('wind'), windArrow: document.querySelector('#wind b'),
  prompt: $('prompt'), toast: $('toast'), touch: $('touch'), frost: $('frost'),
  start: $('screen-start'), intro: $('screen-intro'), result: $('screen-result'), atlas: $('screen-atlas'), pause: $('screen-pause'),
  levelSelect: $('level-select'), loading: $('loading'),
  introNum: $('intro-num'), introName: $('intro-name'), introNameZh: $('intro-name-zh'),
  introGoal: $('intro-goal'), introStars: $('intro-stars'),
  resultKicker: $('result-kicker'), resultTitle: $('result-title'), resultSubtitle: $('result-subtitle'),
  resultStars: $('result-stars'), resultTime: $('result-time'), resultStarsTotal: $('result-stars-total'),
  resultAtlas: $('result-atlas'), resultCond: $('result-cond'),
  atlasList: $('atlas-list'),
};

function fmtTime(s) { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
function starString(n) { n = Math.max(0, Math.min(3, n | 0)); return '★'.repeat(n) + '☆'.repeat(3 - n); }

function updateHUD() {
  const L = LEVELS[state.level];
  if (!L) return;
  els.level.textContent = String(L.id + 1);
  els.shards.textContent = String(state.shards);
  els.stars.textContent = `${totalStars()}/18`;
  els.time.textContent = fmtTime(state.timeLeft);
  els.timerBox.classList.toggle('urgent', state.timeLeft <= 15 && state.phase === 'playing');
}

function updateMeters() {
  const L = LEVELS[state.level];
  if (!L) return;
  const coldOn = !!L.cold;
  els.coldbar.classList.toggle('hidden', !coldOn);
  if (coldOn) {
    els.coldfill.style.width = `${Math.max(0, Math.min(100, state.cold))}%`;
    els.coldbar.classList.toggle('low', state.cold < 35);
  }
  els.frost.classList.toggle('on', coldOn && state.cold <= 0);
  const windy = !!L.wind && state.windGust > 0;
  els.wind.classList.toggle('hidden', !windy);
  if (windy) {
    els.windArrow.style.transform = `rotate(${state.windDir * 180 / Math.PI}deg)`;
    els.windArrow.classList.add('blow');
  } else {
    els.windArrow.classList.remove('blow');
  }
}

let toastTimer = 0;
function toast(msg, ms = 2600) {
  els.toast.textContent = msg; els.toast.classList.remove('hidden'); els.toast.style.opacity = 1;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { els.toast.style.opacity = 0; setTimeout(() => els.toast.classList.add('hidden'), 420); }, ms);
}

let lastObjective = '';
function refreshObjective(force = false) {
  if (state.phase !== 'playing') return;
  const [en, zh] = objectiveText();
  const html = `${en}<span>${zh}</span>`;
  if (force || html !== lastObjective) { els.objective.innerHTML = html; lastObjective = html; }
}
function objectiveText() {
  const L = LEVELS[state.level]; if (!L) return ['', ''];
  const n = nodes[L.district];
  if (L.id === 0) {
    if (n.thawed) return ['The district is warm again.', '街区重新暖起来了。'];
    return state.shards > 0
      ? ['Place the crystal at the frozen lamp (E).', '走到冰封路灯旁按 E 安放暖晶。']
      : ['Gather a warming crystal ◆', '先捡起暖晶碎片。'];
  }
  if (L.id === 1) {
    if (!bridge.thawed) return state.shards > 0
      ? ['Place a shard at the bridge socket (E).', '到桥头插槽按 E 安放暖晶，解冻冰桥。']
      : ['Find a shard and free the frozen bridge.', '找一枚暖晶，解冻冰桥。'];
    if (!n.thawed) return state.shards > 0
      ? ['Cross the bridge and light the lamp (E).', '过桥到路灯旁按 E 点亮。']
      : ['Bring a shard across the bridge.', '带一枚暖晶过桥。'];
    if (!chestTr.collected) return ['Open the festive chest ★★★ — or press E at the lamp to finish.',
      '打开节日宝箱拿三星，或在路灯旁按 E 完成本关。'];
  }
  if (L.id === 2) {
    if (n.thawed) return ['The district is warm again.', '街区重新暖起来了。'];
    return state.shards > 0
      ? ['Return to the lamp and place the crystal (E).', '把暖晶带回路灯旁按 E 安放。']
      : ['Venture deep and bring back a shard.', '深入街区取回暖晶。'];
  }
  if (L.id === 3) {
    if (n.thawed && brazier.lit) return ['Both flames are lit.', '双火点燃了。'];
    if (state.shards > 0) {
      if (!n.thawed && !brazier.lit) return [`Light the ${nearPoint(n.x, n.z, 4) ? 'lamp' : 'brazier'} — both need a shard (E).`, '路灯和火盆各需一枚暖晶，按 E 点亮。'];
      return [`Light the ${!n.thawed ? 'lamp' : 'brazier'} (E).`, `按 E 点亮${!n.thawed ? '路灯' : '火盆'}。`];
    }
    return ['Gather the two shards at the district edges.', '到街区两端收集两枚暖晶。'];
  }
  if (L.id === 4) {
    if (!n.thawed) return state.shards > 0
      ? ['Place the crystal at the lamp (E).', '到路灯旁按 E 安放暖晶。']
      : ['Find a shard for the lamp.', '找一枚暖晶点亮路灯。'];
    if (state.cupCarrying) return ['Carry the cocoa cup to the central altar (E).', '把可可杯送回中央祭坛，按 E 安放。'];
    if (state.cupDelivered) return ['The cocoa is safe.', '可可安全送达。'];
    return ['Pick up the cocoa cup (E).', '按 E 抱起可可杯。'];
  }
  if (L.id === 5) {
    if (!n.thawed) return state.shards > 0
      ? ['Place the last crystal at the lamp (E).', '到最后一盏路灯旁按 E 安放暖晶。']
      : ['Find the last shard.', '找回最后一枚暖晶。'];
    if (state.seq.demo) return ['Watch the crystal song…', '记住枝干水晶亮起的顺序…'];
    if (state.seq.active) return [`Light the branches in order (${state.seq.progress}/4).`, `按顺序点亮枝干水晶（${state.seq.progress}/4）。`];
    if (state.seq.done) return ['The crystal tree is singing.', '水晶树苏醒了。'];
    return ['Return to the great crystal in the plaza.', '回到中央广场的大暖晶旁。'];
  }
  return ['', ''];
}

/* ---------- screens ---------- */
function hideScreens() {
  for (const s of [els.start, els.intro, els.result, els.atlas, els.pause]) s.classList.add('hidden');
}
function renderLevelSelect() {
  els.levelSelect.innerHTML = '';
  LEVELS.forEach((L, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'level-btn';
    const open = i < save.unlocked;
    b.disabled = !open;
    b.innerHTML = `<span class="lv">Lv ${i + 1}</span><span class="nm">${L.nameEn}</span><span class="st">${open ? starString(save.stars[i] || 0) : '🔒 Locked'}</span>`;
    b.addEventListener('click', () => { if (open) showIntro(i); });
    els.levelSelect.appendChild(b);
  });
  $('btn-start').textContent = save.unlocked > 1 ? 'Continue 继续' : 'Begin the Thaw 开始解冻';
}
function showStart() {
  state.phase = 'ready';
  hideScreens();
  els.start.classList.remove('hidden');
  els.hud.classList.add('hidden'); els.touch.classList.add('hidden'); els.prompt.classList.add('hidden');
  els.frost.classList.remove('on');
  renderLevelSelect();
  const done = totalStars();
  els.loading.textContent = done ? `Best so far: ${done}/18 stars · 目前 ${done}/18 星` : 'The cavern is ready. 洞窟已就绪';
}
function showIntro(i) {
  i = Math.max(0, Math.min(DISTRICTS - 1, i));
  if (i >= save.unlocked) return;
  prepareLevel(i);
  state.phase = 'intro';
  hideScreens();
  els.intro.classList.remove('hidden');
  els.hud.classList.add('hidden'); els.touch.classList.add('hidden'); els.prompt.classList.add('hidden');
  const L = LEVELS[i];
  els.introNum.textContent = `Level ${i + 1} of 6 · 第 ${i + 1} 关`;
  els.introName.textContent = L.nameEn;
  els.introNameZh.textContent = L.nameZh;
  els.introGoal.innerHTML = `${L.goalEn}<br><span style="font-size:13.5px;color:var(--muted)">${L.goalZh}</span>`;
  els.introStars.innerHTML =
    `<div>★ Clear the district · 通关</div>` +
    `<div>★★ Finish within ${fmtTime(L.starTime)} · 限时内完成</div>` +
    `<div>★★★ ${L.star3En} · ${L.star3Zh}</div>` +
    `<div style="border-left-color:var(--warm)">${L.tipEn} · ${L.tipZh}</div>`;
}
function enterPlaying() {
  hideScreens();
  state.phase = 'playing';
  els.hud.classList.remove('hidden');
  if (isTouch) els.touch.classList.remove('hidden');
  els.prompt.classList.add('hidden');
  lastObjective = '';
  updateHUD(); updateMeters(); refreshObjective(true);
  const L = LEVELS[state.level];
  toast(`${L.nameEn} · ${L.nameZh}`, 2200);
}
function startLevelDirect(i) {
  prepareLevel(i);
  AudioFX.init();
  enterPlaying();
}
function showAtlas() {
  state.phase = 'ready';
  hideScreens();
  els.atlas.classList.remove('hidden');
  els.hud.classList.add('hidden'); els.touch.classList.add('hidden'); els.prompt.classList.add('hidden');
  renderAtlas();
}
function renderAtlas() {
  els.atlasList.innerHTML = ATLAS.map(a => {
    const open = !!save.treasures[a.key];
    return `<div class="atlas-entry ${open ? 'unlocked' : 'locked'}">
      <div class="ic">${open ? a.icon : '?'}</div>
      <div><b>${open ? a.name : '？？？'}</b><small>${open ? a.zh + ' · ' + a.story : 'Still frozen in the dark. 仍在冰里沉睡。'}</small></div>
    </div>`;
  }).join('');
}
function showResult(ok, stars, opts = {}) {
  hideScreens();
  els.result.classList.remove('hidden');
  els.hud.classList.add('hidden'); els.touch.classList.add('hidden'); els.prompt.classList.add('hidden');
  const L = LEVELS[state.level];
  els.resultTime.textContent = fmtTime(state.elapsed);
  els.resultStarsTotal.textContent = `${totalStars()}/18`;
  els.resultAtlas.textContent = `${atlasCount()}/2`;
  if (opts.final) {
    const total = totalStars(), g = gradeFor(total);
    els.resultKicker.textContent = 'Festival Bell · 节日钟声';
    els.resultTitle.textContent = 'The City Glows Again';
    els.resultSubtitle.textContent = '地下城重新亮起来了';
    els.resultStars.innerHTML = `<span class="on">${g}</span>`;
    els.resultCond.textContent = `Final grade ${g} · 总评级 ${g} — ${total}/18 stars · Atlas ${atlasCount()}/2. Every district is warm again. 全城回暖，宝藏图鉴完成。`;
  } else if (ok) {
    els.resultKicker.textContent = `Level ${L.id + 1} complete · 关卡完成`;
    els.resultTitle.textContent = L.nameEn;
    els.resultSubtitle.textContent = L.nameZh;
    els.resultStars.innerHTML = [0, 1, 2].map(i => `<span class="${i < stars ? 'on' : ''}">★</span>`).join('');
    els.resultCond.textContent = stars >= 3
      ? 'All three stars earned. 三星到手。'
      : `★★★ ${L.star3En} · ${L.star3Zh}`;
  } else {
    els.resultKicker.textContent = 'The bell tolls too soon · 钟声提前敲响';
    els.resultTitle.textContent = 'The Frost Lingers';
    els.resultSubtitle.textContent = '寒冰还没有退去';
    els.resultStars.innerHTML = [0, 1, 2].map(() => '<span>★</span>').join('');
    els.resultCond.textContent = 'Time ran out. Retry this level — your save is kept. 时间用尽，重试本关，存档保留。';
  }
  const showNext = ok && !opts.final && state.level < DISTRICTS - 1;
  $('btn-next').classList.toggle('hidden', !showNext);
  $('btn-retry').textContent = opts.final ? 'Play Again 再来一局' : 'Retry 重试本关';
}

/* ---------- input ---------- */
const keys = new Set();
function setPaused(v) {
  if (state.phase !== 'playing') v = false;
  state.paused = v;
  els.pause.classList.toggle('hidden', !v);
  if (v) {
    const L = LEVELS[state.level];
    $('pause-level').textContent = `Level ${state.level + 1} · ${L.nameEn} ${L.nameZh}`;
    keys.clear(); joy.active = false; joy.dx = joy.dy = 0;
  }
}
addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  if (e.key === 'Escape' || e.key.toLowerCase() === 'p') {
    if (state.phase === 'playing') setPaused(!state.paused);
    return;
  }
  keys.add(e.key.toLowerCase());
  if ((e.key === 'e' || e.key === 'E' || e.key === ' ') && state.phase === 'playing' && !state.paused) interact();
  if (e.key === 'Enter') {
    if (state.phase === 'ready') showIntro(Math.min(DISTRICTS - 1, save.unlocked - 1));
    else if (state.phase === 'intro') { AudioFX.init(); enterPlaying(); }
  }
});
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));

const joy = { active: false, dx: 0, dy: 0, id: null };
(function setupJoystick() {
  const base = $('joystick'), stick = $('stick');
  const R = 38;
  function setStick(dx, dy) { stick.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`; }
  base.addEventListener('pointerdown', e => { joy.active = true; joy.id = e.pointerId; base.setPointerCapture(e.pointerId); move(e); });
  base.addEventListener('pointermove', e => { if (joy.active && e.pointerId === joy.id) move(e); });
  const end = e => { if (e.pointerId === joy.id) { joy.active = false; joy.dx = joy.dy = 0; setStick(0, 0); } };
  base.addEventListener('pointerup', end); base.addEventListener('pointercancel', end);
  function move(e) {
    const r = base.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > R) { dx = dx / len * R; dy = dy / len * R; }
    joy.dx = dx / R; joy.dy = dy / R; setStick(dx, dy);
  }
  $('btn-interact').addEventListener('pointerdown', e => { e.preventDefault(); if (state.phase === 'playing' && !state.paused) interact(); });
})();

function inputVector() {
  let x = 0, z = 0;
  if (keys.has('w') || keys.has('arrowup')) z -= 1;
  if (keys.has('s') || keys.has('arrowdown')) z += 1;
  if (keys.has('a') || keys.has('arrowleft')) x -= 1;
  if (keys.has('d') || keys.has('arrowright')) x += 1;
  if (joy.active) { x += joy.dx; z += joy.dy; }
  const len = Math.hypot(x, z);
  if (len > 1) { x /= len; z /= len; }
  return { x, z, mag: Math.min(1, len) };
}

addEventListener('DOMContentLoaded', () => {});
$('btn-start').addEventListener('click', () => showIntro(Math.min(DISTRICTS - 1, save.unlocked - 1)));
$('btn-atlas').addEventListener('click', showAtlas);
$('btn-atlas-back').addEventListener('click', showStart);
$('btn-intro-start').addEventListener('click', () => { AudioFX.init(); enterPlaying(); });
$('btn-intro-back').addEventListener('click', showStart);
$('btn-next').addEventListener('click', () => { if (state.level < DISTRICTS - 1) showIntro(state.level + 1); });
$('btn-retry').addEventListener('click', () => { AudioFX.init(); prepareLevel(state.level); enterPlaying(); });
$('btn-levels').addEventListener('click', showStart);
$('btn-pause').addEventListener('click', () => { if (state.phase === 'playing') setPaused(!state.paused); });
$('btn-resume').addEventListener('click', () => setPaused(false));
$('btn-pause-retry').addEventListener('click', () => { setPaused(false); AudioFX.init(); prepareLevel(state.level); enterPlaying(); });
$('btn-pause-levels').addEventListener('click', () => { setPaused(false); showStart(); });
$('btn-mute').addEventListener('click', e => {
  AudioFX.muted = !AudioFX.muted;
  e.currentTarget.classList.toggle('muted', AudioFX.muted);
  if (AudioFX.master) AudioFX.master.gain.value = AudioFX.muted ? 0 : .8;
});


/* ---------- level setup ---------- */
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function nearPoint(x, z, r) { return Math.hypot(x - player.pos.x, z - player.pos.z) < r; }

function prepareLevel(idx) {
  state.level = Math.max(0, Math.min(DISTRICTS - 1, idx));
  const L = LEVELS[state.level];
  state.elapsed = 0; state.timeLeft = L.timeLimit; state.shownTime = -1;
  state.shards = 0; state.cold = 100; state.coldEmpty = false;
  state.hit = false; state.usedPity = false;
  state.cupCarrying = false; state.cupDropped = false; state.cupDelivered = false;
  state.sequencePerfect = true; state.pendingComplete = false; state.paused = false;
  state.frozenTime = false; state.finale = false;
  state.windTimer = 12; state.windGust = 0; state.windDir = rnd() * Math.PI * 2;
  state.seq = { active: false, demo: false, t: 0, lastStep: -1, order: shuffle([0, 1, 2, 3]), progress: 0, done: false };
  player.invuln = 0; player.actionLock = 0;
  if (player.body) player.body.visible = true;

  resetNodes(L);
  resetTreasures(L);
  resetWalls(L);
  resetBridge(L);
  resetBrazier(L);
  resetAltar(L);
  resetBranches(L);
  resetWisps(L);
  resetShards(L);
  spawnPlayer(L);
  els.frost.classList.remove('on');
  lastObjective = '';
  updateHUD(); updateMeters();
}

function spawnPlayer(L) {
  const a = districtAngle(L.district);
  player.pos.set(Math.cos(a) * 8.9, 0, Math.sin(a) * 8.9);
  player.heading = Math.atan2(Math.cos(a), Math.sin(a));
  player.group.position.copy(player.pos);
  player.group.rotation.y = player.heading;
}

function resetNodes(L) {
  for (const n of nodes) {
    const open = n.i < L.district;
    n.thawed = open; n.thawT = open ? 1 : 0;
    n.shell.visible = !open; n.shell.material.opacity = .26; n.shell.scale.setScalar(1);
    n.light.intensity = open ? 26 : 0;
    n.glow.material.opacity = open ? .8 : 0;
    n.disc.material.color.setRGB(open ? 1 : .62, open ? .62 : .83, open ? .28 : .94);
    n.disc.material.opacity = open ? .13 : .2;
    n.socket.visible = open;
    for (const h of n.houses) {
      h.shell.visible = !open; h.shell.material.opacity = .26; h.shell.scale.setScalar(1);
      for (const wm of h.windows) {
        wm.color.setHex(open ? 0xffc478 : 0x22344a);
        wm.emissive.setHex(open ? 0xff9a2e : 0x0a1626);
        wm.emissiveIntensity = open ? 1.5 : 1;
      }
      h.group.traverse(o => { if (o.name === 'icicle') o.visible = !open; });
    }
  }
}

function resetWalls(L) {
  const open = L.district + 1;
  for (let j = 0; j < DISTRICTS; j++) {
    const active = (j === 0 && open < DISTRICTS) || (j === open && open < DISTRICTS);
    const w = walls[j];
    w.meltT = active ? 0 : 1; w.target = active ? 0 : 1;
    w.group.visible = active; w.group.scale.y = 1; w.mat.opacity = .32;
  }
}

function resetTreasures(L) {
  for (const tr of treasures) {
    const past = tr.district < L.district;
    tr.freed = past;
    tr.collected = past && !!save.treasures[tr.key];
    tr.kept = false;
    tr.obj.visible = !tr.collected;
    tr.obj.position.set(tr.x, tr.baseY, tr.z);
    tr.obj.scale.copy(tr.baseScale);
    tr.obj.rotation.set(0, tr.baseRotY, 0);
    tr.shell.visible = !tr.freed;
    tr.shell.material.opacity = .26;
    tr.glow.material.opacity = 0;
  }
}

function resetBridge(L) {
  const thawed = L.id !== 1;
  bridge.thawed = thawed; bridge.thawT = thawed ? 1 : 0;
  bridge.shell.visible = !thawed; bridge.shell.material.opacity = .3; bridge.shell.scale.setScalar(1);
  bridge.socket.visible = !thawed;
  bridge.tip.visible = thawed; bridge.tipGlow.visible = thawed;
  bridge.railMat.emissiveIntensity = thawed ? 2.2 : .15;
}

function resetBrazier(L) {
  brazier.lit = L.id > 3;
  brazier.flame.material.opacity = brazier.lit ? .85 : 0;
  brazier.coreMat.emissiveIntensity = brazier.lit ? 2 : .15;
}

function resetAltar(L) {
  altar.group.visible = L.id === 4;
  altar.beam.visible = false;
}

function resetBranches() {
  branchGroup.visible = false;
  for (const b of branches) {
    b.lit = false; b.flash = 0;
    b.mat.emissiveIntensity = .35;
    b.glow.material.opacity = 0;
    b.mesh.position.y = b.baseY;
  }
}

function resetWisps(L) {
  const count = L.wisps || 0;
  const a = districtAngle(L.district);
  const defs = [{ da: -.30, r: 16.2 }, { da: .02, r: 17.4 }, { da: .30, r: 15.8 }];
  for (let i = 0; i < wisps.length; i++) {
    const w = wisps[i];
    w.active = i < count; w.group.visible = w.active; w.group.scale.setScalar(1);
    if (!w.active) continue;
    const baseA = a + defs[i].da, baseR = defs[i].r;
    w.patrol = [
      { x: Math.cos(baseA - .18) * (baseR - 1.2), z: Math.sin(baseA - .18) * (baseR - 1.2) },
      { x: Math.cos(baseA + .18) * (baseR + 1.0), z: Math.sin(baseA + .18) * (baseR + 1.0) },
    ];
    w.x = w.patrol[0].x; w.z = w.patrol[0].z;
    w.target = 1; w.mode = 'patrol'; w.retreat = 0; w.chime = 0;
    w.group.position.set(w.x, 1.4, w.z);
  }
}

function resetShards(L) {
  clearShards();
  const a = districtAngle(L.district);
  for (const sh of L.shards) spawnShardAt(Math.cos(a + sh.da) * sh.r, Math.sin(a + sh.da) * sh.r);
}

/* ---------- interaction ---------- */
function nearestNode() {
  let best = null, bd = 3.1;
  for (const n of nodes) {
    if (n.thawed) continue;
    const d = Math.hypot(n.x - player.pos.x, n.z - player.pos.z);
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}
function nearestTreasure() {
  let best = null, bd = 3.0;
  for (const t of treasures) {
    if (t.key === 'cup' || !t.freed || t.collected) continue;
    const d = Math.hypot(t.x - player.pos.x, t.z - player.pos.z);
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}
function nearestBranch(r = 2.6) {
  let best = null, bd = r;
  for (const b of branches) {
    const d = Math.hypot(b.x - player.pos.x, b.z - player.pos.z);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}
function deny() {
  AudioFX.denied();
  toast('You need a warming-crystal shard ◆  需要一枚暖晶碎片');
}

function interact() {
  if (state.phase !== 'playing') return;
  const L = LEVELS[state.level];
  if (L.id === 5 && state.seq.active) {
    if (state.seq.demo) { toast('Watch the crystal song first. 先看清演示。', 1800); return; }
    const b = nearestBranch(); if (b) { tryBranch(b); return; }
  }
  if (L.id === 4) {
    if (state.cupCarrying && nearPoint(altar.x, altar.z, 3)) { deliverCup(); return; }
    const cx = cupTr.obj.position.x, cz = cupTr.obj.position.z;
    if (!state.cupCarrying && !state.cupDelivered && cupTr.freed && nearPoint(cx, cz, 2.8)) { pickUpCup(); return; }
  }
  if (L.id === 1 && !bridge.thawed && nearPoint(bridge.sx, bridge.sz, 3)) {
    if (state.shards < 1) { deny(); return; }
    state.shards--; thawBridge(); updateHUD(); return;
  }
  if (L.id === 3 && !brazier.lit && nearPoint(brazier.x, brazier.z, 3)) {
    if (state.shards < 1) { deny(); return; }
    state.shards--; lightBrazier(); updateHUD(); return;
  }
  const n = nearestNode();
  if (n) {
    if (state.shards < 1) { deny(); return; }
    state.shards--; thawNode(n); updateHUD(); return;
  }
  const tr = nearestTreasure();
  if (tr) { collectTreasure(tr); return; }
  if (L.id === 1 && nodes[1].thawed && !chestTr.collected && nearPoint(nodes[1].x, nodes[1].z, 3.1)) {
    queueComplete(0);
  }
}

function thawNode(n) {
  if (n.thawed) return;
  n.thawed = true; n.thawT = .0001; n.socket.visible = true;
  playOnce('Interact');
  AudioFX.thaw();
  burst(n.x, 2.6, n.z, 0xbfe3f2, 55, 4.2, 1.0, .15);
  burst(n.x, 3.1, n.z, 0xffc478, 60, 3.4, 1.35, .17);
  if (!reducedMotion) shake = Math.max(shake, .16);
  for (const h of n.houses) {
    for (const wm of h.windows) { wm.color.set(0xffc478); wm.emissive.set(0xff9a2e); wm.emissiveIntensity = 1.5; }
    h.group.traverse(o => { if (o.name === 'icicle') o.visible = false; });
  }
  for (const tr of treasures) {
    if (tr.district === n.i && !tr.freed) {
      tr.freed = true;
      burst(tr.x, 1.4, tr.z, 0xbfe3f2, 45, 3.6, 1.0, .15);
      toast(tr.key === 'cup' ? 'The cocoa cup is free! Press E to pick it up. 可可杯解封了' : 'A treasure is freed from the ice! ♛  宝藏解封了', 3200);
    }
  }
  if (n.i === 5) { branchGroup.visible = true; toast('The crystal tree stirs... 水晶树醒了…', 3000); }
  updateHUD();
  checkGoal();
}

function thawBridge() {
  bridge.thawed = true; bridge.thawT = .0001;
  bridge.socket.visible = false; bridge.tip.visible = true; bridge.tipGlow.visible = true;
  playOnce('Interact');
  AudioFX.bridge();
  burst(bridge.sx, 1.2, bridge.sz, 0xbfe3f2, 42, 3.4, .9, .14);
  burst(bridge.sx, 1.4, bridge.sz, 0xffc478, 30, 2.8, 1.0, .15);
  if (!reducedMotion) shake = Math.max(shake, .1);
  toast('The ice bridge is free — cross the river! 冰桥解冻，可以过河了', 3200);
}

function lightBrazier() {
  brazier.lit = true;
  playOnce('Interact');
  AudioFX.brazier();
  burst(brazier.x, 1.4, brazier.z, 0xff8c3a, 50, 3.4, 1.1, .16);
  toast('The second flame catches! 第二簇火焰亮起', 2600);
  checkGoal();
}

function checkGoal() {
  const L = LEVELS[state.level];
  const n = nodes[L.district];
  if (!n.thawed) return;
  if (L.id === 1) { if (chestTr.collected) queueComplete(600); return; }
  if (L.id === 3) { if (brazier.lit) queueComplete(900); return; }
  if (L.id === 4 || L.id === 5) return;
  queueComplete(900);
}

function queueComplete(ms = 900) {
  if (state.pendingComplete || state.phase !== 'playing') return;
  state.pendingComplete = true;
  const fire = () => {
    if (state.phase !== 'playing' || !state.pendingComplete) return;
    if (state.paused) { setTimeout(fire, 300); return; }
    completeLevel();
  };
  setTimeout(fire, ms);
}

function computeStars() {
  const L = LEVELS[state.level];
  let stars = 1;
  if (state.elapsed <= L.starTime) stars++;
  let special = true;
  if (L.id === 0) special = !state.usedPity;
  else if (L.id === 1) special = !!(chestTr && chestTr.collected);
  else if (L.id === 2) special = !state.hit;
  else if (L.id === 3) special = !state.coldEmpty;
  else if (L.id === 4) special = !state.cupDropped;
  else if (L.id === 5) special = state.sequencePerfect && state.seq.done;
  if (special) stars++;
  return stars;
}

function completeLevel() {
  if (state.phase !== 'playing') return;
  state.pendingComplete = false;
  state.phase = 'complete';
  const L = LEVELS[state.level];
  const stars = computeStars();
  save.stars[L.id] = Math.max(save.stars[L.id] || 0, stars);
  save.unlocked = Math.max(save.unlocked, Math.min(DISTRICTS, L.id + 2));
  writeSave();
  const wi = (L.id + 1) % DISTRICTS;
  walls[wi].target = 1;
  playOnce('Celebrate');
  AudioFX.levelClear(stars);
  burst(player.pos.x, 2.2, player.pos.z, 0xffc478, 60, 3.8, 1.2, .17);
  updateHUD();
  if (L.id === DISTRICTS - 1) {
    runFinale(stars);
  } else {
    if (!reducedMotion) shake = Math.max(shake, .14);
    toast('District thawed! 街区解冻！', 2200);
    setTimeout(() => { if (state.phase === 'complete') showResult(true, stars); }, 1400);
  }
}

function runFinale(stars) {
  state.finale = true;
  for (const w of walls) w.target = 1;
  AudioFX.bell();
  if (!reducedMotion) shake = Math.max(shake, .22);
  let fw = 0;
  const iv = setInterval(() => {
    const a = rnd() * Math.PI * 2, r = 4 + rnd() * 13;
    burst(Math.cos(a) * r, 7 + rnd() * 5, Math.sin(a) * r,
      [0xffc478, 0xff8c5a, 0x9fe0ff, 0xffd9ec][fw % 4], 85, 5.4, 1.7, .19);
    if (++fw >= 10) clearInterval(iv);
  }, 320);
  burst(0, 4.6, 0, 0xffb45e, 160, 6.5, 1.9, .2);
  setTimeout(() => { if (state.phase === 'complete') showResult(true, stars, { final: true }); }, 3200);
}

function failLevel() {
  if (state.phase !== 'playing') return;
  state.pendingComplete = false;
  state.phase = 'failed';
  AudioFX.bell();
  showResult(false, 0);
}

function collectTreasure(t) {
  t.collected = true;
  save.treasures[t.key] = true;
  writeSave();
  playOnce('Interact');
  AudioFX.treasure();
  burst(t.x, 1.5, t.z, 0xffd9a0, 80, 4.6, 1.4, .18);
  toast(`${t.name} added to the Atlas! ♛ ${t.zh} 收入图鉴`, 3200);
  updateHUD();
  checkGoal();
}

/* ---------- cocoa escort ---------- */
function pickUpCup() {
  if (!cupTr.freed || state.cupCarrying || state.cupDelivered) return;
  state.cupCarrying = true;
  cupTr.obj.scale.copy(cupTr.baseScale);
  cupTr.glow.material.opacity = 0;
  playOnce('Interact');
  AudioFX.cup();
  toast('Carry the cocoa to the central altar. 把可可杯送回中央祭坛。', 2800);
}
function dropCup() {
  if (!state.cupCarrying) return;
  state.cupCarrying = false; state.cupDropped = true;
  cupTr.obj.position.set(player.pos.x, cupTr.baseY, player.pos.z);
  cupTr.obj.rotation.set(0, cupTr.baseRotY, 0);
  AudioFX.cupDrop();
  toast('The cocoa cup fell! Pick it up again. 可可杯掉了，快捡起来。', 3000);
}
function deliverCup() {
  if (!state.cupCarrying) return;
  state.cupCarrying = false; state.cupDelivered = true;
  cupTr.collected = true; cupTr.kept = true;
  cupTr.obj.position.set(altar.x, 1.02, altar.z);
  cupTr.obj.scale.copy(cupTr.baseScale).multiplyScalar(.78);
  cupTr.obj.rotation.set(0, districtAngle(4) + Math.PI / 2, 0);
  save.treasures.cup = true; writeSave();
  playOnce('Interact');
  AudioFX.treasure();
  burst(altar.x, 1.8, altar.z, 0xffd9a0, 80, 4.4, 1.4, .18);
  toast('Cocoa delivered to the altar! ☕ 可可送达祭坛', 3200);
  updateHUD();
  queueComplete(700);
}

/* ---------- crystal tree sequence ---------- */
function startSequence() {
  state.frozenTime = true;
  state.seq.active = true; state.seq.demo = true; state.seq.t = 0;
  state.seq.lastStep = -1; state.seq.progress = 0; state.seq.done = false;
  branches.forEach(b => { b.lit = false; b.flash = 0; });
  branchGroup.visible = true;
  toast('Watch the crystal song… 记住枝干水晶亮起的顺序', 3400);
}
function updateSequence(dt, t) {
  const L = LEVELS[state.level];
  if (L.id !== 5) return;
  if (!state.seq.active) {
    if (nodes[5].thawed && !state.seq.done && Math.hypot(player.pos.x, player.pos.z) < 7.4) startSequence();
    return;
  }
  if (!state.seq.demo) return;
  state.seq.t += dt;
  const step = Math.floor(state.seq.t / .62);
  if (step < 4 && step !== state.seq.lastStep) {
    const b = branches[state.seq.order[step]];
    if (b) { b.flash = .55; AudioFX.branch(step); }
    state.seq.lastStep = step;
  }
  if (state.seq.t > 4 * .62 + .55) {
    state.seq.demo = false; state.seq.t = 0;
    toast('Now repeat the order · 按顺序点亮枝干', 2800);
  }
}
function tryBranch(b) {
  if (!state.seq.active || state.seq.demo) return;
  if (b.idx === state.seq.order[state.seq.progress]) {
    b.lit = true; b.flash = .4;
    state.seq.progress++;
    AudioFX.branch(state.seq.progress - 1);
    burst(b.x, 1.6, b.z, 0xffc478, 28, 2.4, .8, .12);
    if (state.seq.progress >= 4) finishSequence();
  } else {
    state.sequencePerfect = false;
    for (const x of branches) { x.lit = false; x.flash = 0; }
    state.seq.progress = 0; state.seq.demo = true; state.seq.t = 0; state.seq.lastStep = -1;
    AudioFX.denied();
    toast('Wrong note — watch the song again. 音序错误，再听一遍。', 3000);
  }
}
function finishSequence() {
  state.seq.active = false; state.seq.done = true;
  state.frozenTime = true;
  AudioFX.treasure();
  toast('The crystal tree answers! 水晶树苏醒了！', 3000);
  queueComplete(1100);
}

/* ---------- wisps / cold / wind ---------- */
function updateWisps(dt, t) {
  for (let i = 0; i < wisps.length; i++) {
    const w = wisps[i];
    if (!w.active) continue;
    if (w.retreat > 0) {
      w.retreat -= dt;

      w.group.scale.setScalar(Math.max(.05, w.retreat / 2));
      if (w.retreat <= 0) {
        w.x = w.patrol[0].x; w.z = w.patrol[0].z; w.target = 1; w.mode = 'patrol';
        w.group.scale.setScalar(1); w.group.position.set(w.x, 1.4, w.z);
      }
      continue;
    }
    const dx = player.pos.x - w.x, dz = player.pos.z - w.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 6) w.mode = 'chase';
    else if (dist > 9) w.mode = 'patrol';
    let tx, tz, speed;
    if (w.mode === 'chase') { tx = player.pos.x; tz = player.pos.z; speed = 3.2; }
    else {
      const p = w.patrol[w.target]; tx = p.x; tz = p.z; speed = 1.4;
      if (Math.hypot(tx - w.x, tz - w.z) < .45) w.target = (w.target + 1) % w.patrol.length;
    }
    const d = Math.hypot(tx - w.x, tz - w.z);
    if (d > .001) {
      const st = Math.min(d, speed * dt);
      w.x += (tx - w.x) / d * st; w.z += (tz - w.z) / d * st;
    }
    w.group.position.set(w.x, 1.4 + Math.sin(t * 2.2 + i) * .22, w.z);
    w.core.rotation.y += dt * 2.2; w.core.rotation.x += dt * 1.3;
    w.glow.material.opacity = .45 + Math.sin(t * 3 + i) * .15;
    if (dist < 6) { w.chime += dt; if (w.chime > 1.1) { w.chime = 0; AudioFX.wispChime(); } }
    if (dist < 1.0 && player.invuln <= 0) hitPlayer(w);
  }
}
function hitPlayer(w) {
  state.hit = true; player.invuln = 1.6;
  if (LEVELS[state.level].id === 4 && state.cupCarrying) {
    dropCup();
  } else if (state.shards > 0) {
    state.shards--;
    const a = rnd() * Math.PI * 2, d = 1.8 + rnd() * .6;
    spawnShardAt(player.pos.x + Math.cos(a) * d, player.pos.z + Math.sin(a) * d);
    toast('A shard slipped away! ◆ 碎片掉了', 2600);
  } else {
    toast('The wisp brushes past! 冰灵擦身而过', 2000);
  }
  AudioFX.wispHit();
  burst(player.pos.x, 1.3, player.pos.z, 0x9fdcff, 40, 3.2, 1.0, .14);
  if (!reducedMotion) shake = Math.max(shake, .12);
  w.retreat = 2; w.mode = 'patrol';
  updateHUD();
}

function updateCold(dt) {
  const L = LEVELS[state.level];
  if (!L.cold) return;
  let warm = Math.hypot(player.pos.x, player.pos.z) <= PLAZA_R;
  if (!warm) {
    for (const n of nodes) {
      if (n.thawed && Math.hypot(n.x - player.pos.x, n.z - player.pos.z) < 6) { warm = true; break; }
    }
  }
  if (warm) state.cold = Math.min(100, state.cold + 14 * dt);
  else state.cold = Math.max(0, state.cold - 2.2 * dt);
  if (state.cold <= 0 && !state.coldEmpty) {
    state.coldEmpty = true;
    AudioFX.denied();
    toast('The cold bites — return to the light! 太冷了，快回到暖光里。', 3000);
  }
}

function updateWind(dt) {
  const L = LEVELS[state.level];
  if (!L.wind) return;
  state.windTimer -= dt;
  if (state.windTimer <= 0) {
    state.windTimer = 12; state.windGust = 2.5;
    state.windDir = rnd() * Math.PI * 2;
    AudioFX.windGust();
  }
  if (state.windGust > 0) {
    state.windGust -= dt;
    player.pos.x += Math.cos(state.windDir) * 2.2 * dt;
    player.pos.z += Math.sin(state.windDir) * 2.2 * dt;
  }
}

function pickupShards() {
  for (const s of shardPool) {
    if (!s.active || s.taken) continue;
    if (Math.hypot(s.x - player.pos.x, s.z - player.pos.z) > 1.15) continue;
    if (state.shards >= 3) continue;
    s.taken = true; s.active = false;
    s.mesh.visible = false; s.glow.visible = false;
    state.shards++;
    state.cold = Math.min(100, state.cold + 18);
    AudioFX.pickup();
    burst(s.x, 1, s.z, 0xffc478, 26, 2.6, .8, .14);
    updateHUD();
  }
}

function checkPity() {
  if (state.shards > 0 || activeShardCount() > 0 || state.pendingComplete) return;
  const a = districtAngle(LEVELS[state.level].district);
  if (spawnShardAt(Math.cos(a) * 5.2, Math.sin(a) * 5.2)) {
    state.usedPity = true;
    toast('A shard glows in the plaza ◆ 广场出现一枚保底暖晶', 3000);
  }
}

function normalizeAngle(a) { while (a > Math.PI) a -= Math.PI * 2; while (a <= -Math.PI) a += Math.PI * 2; return a; }

function clampSector() {
  const L = LEVELS[state.level];
  const open = L.district + 1;
  if (open >= DISTRICTS) return;
  const r = Math.hypot(player.pos.x, player.pos.z);
  if (r <= PLAZA_R + .15) return;
  const th = Math.atan2(player.pos.z, player.pos.x);
  let rel = th - ARC_START;
  rel = ((rel % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const width = open * SECTOR;
  if (rel <= width) return;
  const margin = .05;
  const nt = (rel - width <= Math.PI * 2 - rel) ? ARC_START + width - margin : ARC_START + margin;
  player.pos.x = Math.cos(nt) * r;
  player.pos.z = Math.sin(nt) * r;
}

function clampRiver() {
  const a1 = districtAngle(1);
  const da = normalizeAngle(Math.atan2(player.pos.z, player.pos.x) - a1);
  if (Math.abs(da) > SECTOR_HALF + .02) return;
  const r = Math.hypot(player.pos.x, player.pos.z);
  if (r < RIVER_IN - .42 || r > RIVER_OUT + .42) return;
  if (bridge.thawed && Math.abs(da) < BRIDGE_HALF_ANGLE) return;
  const nr = r <= (RIVER_IN + RIVER_OUT) / 2 ? RIVER_IN - .45 : RIVER_OUT + .45;
  player.pos.x *= nr / r;
  player.pos.z *= nr / r;
}


/* ---------- per-frame update ---------- */
const clock = new THREE.Clock();
let stepAcc = 0;
function lerp(a, b, k) { return a + (b - a) * k; }
function easeOut(x) { return 1 - Math.pow(1 - x, 3); }

function update(dt, t) {
  const L = LEVELS[state.level];
  const playing = state.phase === 'playing' && !state.paused;

  if (playing) {
    if (L.wind) updateWind(dt);
    const iv = inputVector();
    player.moving = iv.mag > .08;
    player.moveMag = iv.mag;
    if (player.moving) {
      const speed = 6.4 * iv.mag * (state.cold <= 0 ? .55 : 1) * (state.cupCarrying ? .8 : 1);
      player.pos.x += iv.x * speed * dt;
      player.pos.z += iv.z * speed * dt;
      const targetHeading = Math.atan2(iv.x, iv.z);
      let dh = targetHeading - player.heading;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      player.heading += dh * Math.min(1, dt * 11);
      stepAcc += dt * iv.mag;
      if (stepAcc > .34) { stepAcc = 0; AudioFX.step(); }
    }
    const rr = Math.hypot(player.pos.x, player.pos.z);
    if (rr > WORLD_R - .8) { player.pos.x *= (WORLD_R - .8) / rr; player.pos.z *= (WORLD_R - .8) / rr; }
    clampSector();
    clampRiver();
    for (const c of colliders) {
      if (!c || c.r <= 0) continue;
      const dx = player.pos.x - c.x, dz = player.pos.z - c.z;
      const d = Math.hypot(dx, dz), min = c.r + .42;
      if (d < min && d > .0001) { player.pos.x = c.x + dx / d * min; player.pos.z = c.z + dz / d * min; }
    }

    if (!state.frozenTime) {
      state.elapsed += dt;
      state.timeLeft = Math.max(0, L.timeLimit - state.elapsed);
      const shown = Math.ceil(state.timeLeft);
      if (shown !== state.shownTime) { state.shownTime = shown; updateHUD(); }
      if (state.timeLeft <= 0) failLevel();
    }
    if (!state.cupCarrying) pickupShards();
    checkPity();
    if (L.cold) updateCold(dt);
    if (L.wisps) updateWisps(dt, t);
    if (L.id === 5) updateSequence(dt, t);
    if (player.invuln > 0) player.invuln -= dt;
    refreshObjective();
  } else {
    player.moving = false;
  }

  if (player.body) player.body.visible = player.invuln > 0 ? (Math.floor(t * 12) % 2 === 0) : true;

  if (player.mixer) {
    if (player.actionLock > 0) player.actionLock -= dt;
    else if (state.phase === 'playing' && !state.paused) setAction(player.moving ? 'Walk' : 'Idle');
    else if (state.phase !== 'complete' && state.phase !== 'failed') setAction('Idle');
    if (player.actions.Walk) player.actions.Walk.timeScale = .75 + player.moveMag * .65;
    if (!state.paused) player.mixer.update(dt);
  }
  player.group.position.copy(player.pos);
  player.group.rotation.y = player.heading;

  for (const s of shardPool) {
    if (!s.active || s.taken) continue;
    s.mesh.rotation.y += dt * 2.2;
    s.mesh.position.y = .75 + Math.sin(t * 2.4 + s.phase) * .16;
    s.glow.position.y = s.mesh.position.y;
    s.glow.material.opacity = .42 + Math.sin(t * 3 + s.phase) * .16;
  }

  let warmTotal = 0;
  for (const n of nodes) {
    if (n.thawed && n.thawT < 1) n.thawT = Math.min(1, n.thawT + dt / 1.6);
    const k = n.thawed ? easeOut(n.thawT) : 0;
    warmTotal += k;
    n.shell.material.opacity = .26 * (1 - k);
    n.shell.scale.setScalar(Math.max(.001, 1 - k * .92));
    n.shell.visible = k < .98;
    n.light.intensity = 26 * k;
    n.glow.material.opacity = .8 * k;
    n.disc.material.color.setRGB(lerp(.62, 1, k), lerp(.83, .62, k), lerp(.94, .28, k));
    n.disc.material.opacity = lerp(.2, .13, k);
    if (n.socket.visible) { n.socket.rotation.y += dt * 1.8; n.socket.position.y = .55 + Math.sin(t * 2.6 + n.i) * .1; }
    for (const h of n.houses) {
      h.shell.material.opacity = .26 * (1 - k);
      h.shell.visible = k < .98;
    }
  }
  const warmFrac = warmTotal / DISTRICTS;
  ambientWarm.intensity = warmFrac * .55;
  moon.intensity = lerp(1.5, 1.05, warmFrac);
  scene.fog.color.setRGB(lerp(.055, .13, warmFrac), lerp(.11, .1, warmFrac), lerp(.19, .13, warmFrac));

  for (const w of walls) {
    if (w.meltT < w.target) w.meltT = Math.min(1, w.meltT + dt / 1.4);
    const k = easeOut(w.meltT);
    w.mat.opacity = .36 * (1 - k);
    w.group.scale.y = Math.max(.001, 1 - .92 * k);
    if (k >= .995) w.group.visible = false;
  }

  if (bridge) {
    if (bridge.thawed && bridge.thawT < 1) bridge.thawT = Math.min(1, bridge.thawT + dt / 1.3);
    const bk = bridge.thawed ? easeOut(bridge.thawT) : 0;
    bridge.shell.material.opacity = .3 * (1 - bk);
    bridge.shell.scale.setScalar(Math.max(.001, 1 - bk * .9));
    bridge.shell.visible = bk < .98;
    bridge.railMat.emissiveIntensity = lerp(.15, 2.2, bk);
    if (bridge.tip.visible) {
      bridge.tip.rotation.y += dt * 2;
      bridge.tipGlow.material.opacity = .4 + Math.sin(t * 3) * .15;
    }
  }
  if (river) river.material.emissiveIntensity = .42 + Math.sin(t * 1.4) * .14;

  if (brazier && brazier.lit) {
    brazier.flame.material.opacity = .65 + Math.sin(t * 5) * .18;
    brazier.coreMat.emissiveIntensity = 1.8 + Math.sin(t * 4) * .35;
  }

  if (altar) {
    const showBeam = LEVELS[state.level].id === 4 && cupTr.freed && !state.cupDelivered;
    altar.beam.visible = showBeam;
    if (showBeam) altar.beam.material.opacity = .18 + Math.sin(t * 2) * .06;
  }

  if (branchGroup) {
    if (LEVELS[state.level].id === 5 && nodes[5].thawed) branchGroup.visible = true;
    if (branchGroup.visible) {
      for (const b of branches) {
        b.flash = Math.max(0, b.flash - dt);
        b.mat.emissiveIntensity = b.lit ? 2.8 : (b.flash > 0 ? 3.6 : .35);
        b.glow.material.opacity = b.lit ? .55 : (b.flash > 0 ? .85 : 0);
        b.mesh.rotation.y += dt * (b.lit ? 1.2 : .35);
        b.mesh.position.y = b.baseY + (b.lit ? Math.sin(t * 2 + b.idx) * .08 : 0);
      }
    }
  }

  for (const tr of treasures) {
    const target = tr.freed ? 0 : .26;
    tr.shell.material.opacity += (target - tr.shell.material.opacity) * Math.min(1, dt * 2.4);
    tr.shell.visible = tr.shell.material.opacity > .02;
    if (tr.key === 'cup') {
      if (state.cupCarrying) {
        tr.obj.visible = true;
        tr.obj.position.set(player.pos.x, 1.72 + Math.sin(t * 3) * .04, player.pos.z);
        tr.obj.rotation.y = player.heading;
        tr.glow.material.opacity = 0;
        continue;
      }
      if (tr.kept) { tr.obj.visible = true; tr.glow.material.opacity = .45 + Math.sin(t * 3) * .15; continue; }
    }
    if (tr.collected) {
      tr.obj.rotation.y += dt * 1.4;
      tr.obj.position.y += dt * .5;
      tr.obj.scale.multiplyScalar(Math.max(.01, 1 - dt * .8));
      tr.glow.material.opacity = 0;
      continue;
    }
    tr.glow.material.opacity = tr.freed ? .55 + Math.sin(t * 3.2) * .2 : 0;
    if (tr.freed) tr.obj.position.y = tr.baseY + Math.sin(t * 2) * .07;
  }
  if (cupTr && cupTr.kept && state.cupCarrying) cupTr.kept = false;

  const centralK = state.finale ? 1 : warmFrac;
  if (centralShell) {
    centralShell.material.opacity = .26 * (1 - centralK);
    centralShell.visible = centralK < .98;
  }
  if (centralLight) centralLight.intensity = 6 + centralK * 46 + Math.sin(t * 2.2) * 2.5;
  if (centralCrystal) centralCrystal.rotation.y += dt * (state.finale ? .25 : .03);

  const sp = snowGeo.attributes.position;
  for (let i = 0; i < SNOW_N; i++) {
    sp.array[i * 3 + 1] -= dt * (1.1 + (i % 5) * .22);
    sp.array[i * 3] += Math.sin(t * .8 + i) * dt * .35;
    if (sp.array[i * 3 + 1] < 0) sp.array[i * 3 + 1] = 20;
  }
  sp.needsUpdate = true;
  snow.material.opacity = lerp(.75, .3, warmFrac);
  updateBursts(dt);

  const idle = state.phase === 'ready' || state.phase === 'loading' || state.phase === 'intro' || state.phase === 'tune';
  const portrait = camera.aspect < .85;
  const camOff = portrait ? new THREE.Vector3(0, 18.5, 16) : new THREE.Vector3(0, 12.5, 14.5);
  const focus = player.pos.clone().add(new THREE.Vector3(0, 1.1, 0));
  const desired = focus.clone().add(camOff);
  if (idle && state.phase !== 'tune') {
    const a = t * .07;
    desired.set(Math.sin(a) * 19, 11.5, Math.cos(a) * 19);
    focus.set(0, 1.2, 2);
  }
  if (params.has('tune')) {
    focus.copy(player.pos).add(new THREE.Vector3(0, 1, 0));
    desired.copy(player.pos).add(new THREE.Vector3(2.4, 1.8, -4.8));
  }
  camera.position.lerp(desired, Math.min(1, dt * (playing ? 3.2 : 1.4)));
  camTarget.lerp(focus, Math.min(1, dt * 4));
  if (shake > .001) {
    camera.position.x += (Math.random() - .5) * shake;
    camera.position.y += (Math.random() - .5) * shake;
    shake *= Math.pow(.02, dt);
  }
  camera.lookAt(camTarget);

  updateMeters();
  updatePrompt();
}

const promptVec = new THREE.Vector3();
function getPrompt() {
  if (state.phase !== 'playing') return null;
  const L = LEVELS[state.level];
  const key = isTouch ? '✦' : 'E';
  if (L.id === 5 && state.seq.active) {
    if (state.seq.demo) return { html: '♪ Watch the crystal song 记住音序', x: 0, y: 6.8, z: 0 };
    const b = nearestBranch();
    if (b) return { html: `<b>${key}</b>Light this branch 点亮枝干`, x: b.x, y: 1.8, z: b.z };
    return null;
  }
  if (L.id === 4) {
    if (state.cupCarrying) {
      if (nearPoint(altar.x, altar.z, 3)) return { html: `<b>${key}</b>Place the cocoa on the altar 安放可可`, x: altar.x, y: 2.4, z: altar.z };
    } else if (!state.cupDelivered && cupTr.freed) {
      const cx = cupTr.obj.position.x, cz = cupTr.obj.position.z;
      if (nearPoint(cx, cz, 2.8)) return { html: `<b>${key}</b>Pick up the cocoa cup 抱起可可杯`, x: cx, y: 1.5, z: cz };
    }
  }
  if (L.id === 1 && !bridge.thawed && nearPoint(bridge.sx, bridge.sz, 3)) {
    return { html: `<b>${key}</b>Free the frozen bridge 解冻冰桥`, x: bridge.sx, y: 1.7, z: bridge.sz };
  }
  if (L.id === 3 && !brazier.lit && nearPoint(brazier.x, brazier.z, 3)) {
    return { html: `<b>${key}</b>Light the brazier 点燃火盆`, x: brazier.x, y: 1.7, z: brazier.z };
  }
  const n = nearestNode();
  if (n) {
    const html = state.shards > 0
      ? `<b>${key}</b>Place a warming crystal 安放暖晶`
      : 'Frozen lamp — needs a shard ◆ 需要暖晶碎片';
    return { html, x: n.x, y: 4.3, z: n.z };
  }
  const tr = nearestTreasure();
  if (tr) return { html: `<b>${key}</b>Free the treasure 收集宝藏`, x: tr.x, y: 2.6, z: tr.z };
  if (L.id === 1 && nodes[1].thawed && !chestTr.collected && nearPoint(nodes[1].x, nodes[1].z, 3.1)) {
    return { html: `<b>${key}</b>Finish level 完成本关`, x: nodes[1].x, y: 4.3, z: nodes[1].z };
  }
  return null;
}
function updatePrompt() {
  if (state.phase !== 'playing') { els.prompt.classList.add('hidden'); return; }
  const p = getPrompt();
  if (!p) { els.prompt.classList.add('hidden'); return; }
  promptVec.set(p.x, p.y, p.z).project(camera);
  if (promptVec.z > 1) { els.prompt.classList.add('hidden'); return; }
  els.prompt.innerHTML = p.html;
  els.prompt.style.left = `${(promptVec.x * .5 + .5) * innerWidth}px`;
  els.prompt.style.top = `${(-promptVec.y * .5 + .5) * innerHeight}px`;
  els.prompt.classList.remove('hidden');
}

let frames = 0, fpsT = performance.now(), fps = 0;
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), .05);
  const t = clock.elapsedTime;
  update(dt, t);
  renderer.render(scene, camera);
  frames++;
  const now = performance.now();
  if (now - fpsT >= 1000) { fps = Math.round(frames * 1000 / (now - fpsT)); frames = 0; fpsT = now; }
}

/* ---------- staff tuning panel (?tune=1) ---------- */
function buildTunePanel() {
  state.phase = 'tune';
  hideScreens();
  els.hud.classList.add('hidden'); els.touch.classList.add('hidden'); els.prompt.classList.add('hidden');
  camera.position.set(player.pos.x + 2.4, 1.8, player.pos.z - 4.8);
  camTarget.copy(player.pos).add(new THREE.Vector3(0, 1, 0));
  const panel = document.createElement('div');
  panel.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:99;background:rgba(16,24,40,.92);' +
    'color:#f3e5c8;padding:12px 14px;border-radius:12px;font:13px/1.5 sans-serif;width:250px;max-width:80vw';
  panel.innerHTML = '<b>木杖位置调整</b><div id="tune-poses" style="margin:6px 0"></div><div id="tune-sliders"></div>' +
    '<div id="tune-read" style="margin-top:6px;word-break:break-all"></div>' +
    '<button id="tune-copy" style="margin-top:6px;padding:6px 12px;border-radius:8px;border:0;background:#ffb45e;font-weight:700">复制参数</button>';
  document.body.appendChild(panel);
  const poses = panel.querySelector('#tune-poses');
  for (const name of ['Idle', 'Walk', 'Interact', 'Celebrate']) {
    const b = document.createElement('button');
    b.textContent = name;
    b.style.cssText = 'margin-right:6px;padding:5px 9px;border-radius:8px;border:0;background:#2c3e5c;color:#f3e5c8';
    b.onclick = () => { if (name === 'Idle' || name === 'Walk') { player.actionLock = 1e9; setAction(name); } else playOnce(name); };
    poses.appendChild(b);
  }
  const defs = [['x', '左右', -.35, .35, .005], ['y', '上下(握点)', -1.1, -.1, .01], ['z', '前后', -.35, .35, .005],
    ['rx', '前后倾', -.8, .8, .02], ['rz', '左右倾', -.8, .8, .02], ['s', '大小', .6, 1.5, .02]];
  const sliders = panel.querySelector('#tune-sliders');
  const read = panel.querySelector('#tune-read');
  const show = () => read.textContent = JSON.stringify(STAFF_TUNE);
  for (const [key, label, min, max, step] of defs) {
    const row = document.createElement('label');
    row.style.cssText = 'display:flex;align-items:center;gap:8px;margin:3px 0';
    row.innerHTML = `<span style="width:64px">${label}</span>`;
    const input = document.createElement('input');
    input.type = 'range'; input.min = min; input.max = max; input.step = step; input.value = STAFF_TUNE[key];
    input.style.flex = '1';
    input.oninput = () => { STAFF_TUNE[key] = parseFloat(input.value); applyStaffTune(); show(); };
    row.appendChild(input); sliders.appendChild(row);
  }
  show();
  panel.querySelector('#tune-copy').onclick = async (e) => {
    try { await navigator.clipboard.writeText(JSON.stringify(STAFF_TUNE)); e.target.textContent = '已复制'; }
    catch { e.target.textContent = '复制失败，请截图'; }
  };
}

/* ---------- boot ---------- */
const bootT = performance.now();
(async () => {
  try {
    await buildCity();
    buildShardPool();
    buildWisps();
    await buildPlayer();
    renderer.compile(scene, camera);
    state.phase = 'ready';
    els.loading.textContent = 'The cavern is ready. 洞窟已就绪';
    camera.position.set(0, 11.5, 19);
    camTarget.set(0, 1.2, 2);
    updateHUD(); updateMeters();
    if (params.has('tune')) {
      prepareLevel(0);
      buildTunePanel();
    } else {
      const lv = parseInt(params.get('level'), 10);
      if (Number.isFinite(lv)) startLevelDirect(Math.max(0, Math.min(DISTRICTS - 1, lv - 1)));
      else if (params.has('autostart')) startLevelDirect(Math.min(DISTRICTS - 1, save.unlocked - 1));
      else { prepareLevel(Math.min(DISTRICTS - 1, save.unlocked - 1)); showStart(); }
    }
  } catch (err) {
    els.loading.textContent = 'Failed to load models: ' + err.message;
    console.error(err);
  }
})();

/* test hooks */
window.__game = {
  state, player, scene, nodes, treasures, shards: shardPool, keys, LEVELS, walls, wisps, branches,
  get save() { return save; },
  get bridge() { return bridge; },
  get brazier() { return brazier; },
  get altar() { return altar; },
  get cup() { return cupTr; },
  get level() { return state.level; },
  get fps() { return fps; },
  get anim() { return player.currentAction ? player.currentAction.getClip().name : null; },
  clips: () => Object.keys(player.actions),
  loadMs: () => Math.round(performance.now() - bootT),
  get stars() { return computeStars(); },
  startLevel(n) { startLevelDirect(n); },
  start() { showIntro(Math.min(DISTRICTS - 1, save.unlocked - 1)); },
  teleport(x, z) { player.pos.set(x, 0, z); },
  giveShards(n) { state.shards = Math.min(3, state.shards + n); updateHUD(); },
  interact,
  completeLevel,
  setCold(v) { state.cold = v; },
  setTimeLeft(v) { state.timeLeft = v; },
  thawAll() { nodes.forEach(n => { if (!n.thawed) { n.thawed = true; n.thawT = .0001; n.socket.visible = true; } }); updateHUD(); },
  resetSave() { localStorage.removeItem(SAVE_KEY); save = defaultSave(); },
};

loop();
