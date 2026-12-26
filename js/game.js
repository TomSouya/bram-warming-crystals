import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/meshopt_decoder.module.js';

/* ============ Bram and the Warming Crystals ============
   Meshy #SomeonesSanta Wish #9 — thaw the frozen underground city. */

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

/* ---------- lights ---------- */
scene.add(new THREE.HemisphereLight(0x9fc4e8, 0x2a2118, 0.85));
const moon = new THREE.DirectionalLight(0xbcd8f5, 1.5);
moon.position.set(-14, 26, 10);
moon.castShadow = true;
moon.shadow.mapSize.set(1024, 1024);
moon.shadow.camera.left = -30; moon.shadow.camera.right = 30;
moon.shadow.camera.top = 30; moon.shadow.camera.bottom = -30;
moon.shadow.bias = -0.0006;
scene.add(moon);
const ambientWarm = new THREE.AmbientLight(0xffb877, 0); // grows as city thaws
scene.add(ambientWarm);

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
  for (let i = 0; i < 260; i++) { // cobbles
    const x = rnd() * s, y = rnd() * s, r = 13 + rnd() * 20, tone = 62 + rnd() * 36;
    g.fillStyle = `rgb(${tone * .82},${tone * .98},${tone * 1.22})`;
    g.beginPath(); g.ellipse(x, y, r, r * .78, rnd() * 3, 0, 7); g.fill();
    g.fillStyle = 'rgba(220,240,255,.16)';
    g.beginPath(); g.ellipse(x - r * .25, y - r * .3, r * .55, r * .32, 0, 0, 7); g.fill();
  }
  for (let i = 0; i < 22; i++) { // ice cracks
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

/* ---------- world ---------- */
const WORLD_R = 25;
const colliders = []; // {x,z,r}
const ground = new THREE.Mesh(new THREE.CircleGeometry(WORLD_R + 3, 64),
  new THREE.MeshStandardMaterial({ map: groundTex, roughness: .55, color: 0xcfe2f2 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

const wall = new THREE.Mesh(new THREE.CylinderGeometry(WORLD_R + 4.5, WORLD_R + 6, 26, 48, 1, true),
  new THREE.MeshStandardMaterial({ map: rockTex, side: THREE.BackSide, roughness: 1 }));
wall.position.y = 11; scene.add(wall);

// stalactites + rim rocks (instanced)
const stalMat = new THREE.MeshStandardMaterial({ color: 0x3d4c63, roughness: 1, flatShading: true });
const dummy = new THREE.Object3D();
function instanced(geo, mat, count, place, shadow=false) {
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
    // icicles under eaves
    const ic = new THREE.Mesh(new THREE.ConeGeometry(.07, .5 + rnd() * .4, 5), M.iceSolid);
    ic.position.set(x + (rnd() - .5) * .4, h - .25, z); ic.rotation.x = Math.PI; ic.translateZ(.1);
    ic.name = 'icicle'; g.add(ic);
  });
  // frozen shell over whole house (fades on thaw)
  const shell = new THREE.Mesh(new THREE.BoxGeometry(w + .5, h + h * .7, d + .5), M.ice.clone());
  shell.position.y = (h + h * .7) / 2 - .1; shell.name = 'shell'; g.add(shell);
  return { group: g, windows: winMats, shell };
}

/* ---------- districts / nodes ---------- */
const DISTRICTS = 6;
const nodes = [];   // lamp nodes
const treasures = [];
const shards = [];
let centralCrystal = null, centralLight = null, centralShell = null;

const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const modelCache = {};
async function loadModel(name) {
  if (!modelCache[name]) modelCache[name] = await loader.loadAsync(`models/${name}.glb`);
  return modelCache[name].scene.clone(true);
}
async function loadCharacter() {
  // Skinned mesh: never clone (clone would keep the original skeleton).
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

async function buildCity() {
  // central crystal landmark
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

  const lampProto = await loadModel('lamp');
  for (let i = 0; i < DISTRICTS; i++) {
    const a = i / DISTRICTS * Math.PI * 2 + .32;
    const nx = Math.cos(a) * 13.5, nz = Math.sin(a) * 13.5;
    // thaw disc (ice -> warm)
    const disc = new THREE.Mesh(new THREE.CircleGeometry(6.9, 36),
      new THREE.MeshBasicMaterial({ color: 0x9fd4f0, transparent: true, opacity: .2, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2; disc.position.set(nx, .03, nz); scene.add(disc);
    // lamp
    const lamp = fitHeight(lampProto.clone(true), 3.4);
    lamp.position.set(nx, 0, nz); scene.add(lamp);
    const shell = new THREE.Mesh(new THREE.ConeGeometry(.85, 3.9, 8), M.ice.clone());
    shell.position.set(nx, 1.95, nz); scene.add(shell);
    // Keep every lamp light in the scene from the first frame (intensity 0 while frozen).
    // Toggling light.visible on thaw changes the point-light count and forces Three.js
    // to recompile every material's shader program, which caused a severe hitch per lamp.
    const light = new THREE.PointLight(0xffb45e, 0, 15, 1.7);
    light.position.set(nx, 3.1, nz); scene.add(light);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(), color: 0xffc478, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.setScalar(4.6); glow.position.set(nx, 3.15, nz); scene.add(glow);
    // shard socket crystal beside lamp (appears when thawed)
    const socket = new THREE.Mesh(new THREE.OctahedronGeometry(.34), M.crystalGlow.clone());
    socket.position.set(nx + Math.cos(a + 1.57) * 1.15, .55, nz + Math.sin(a + 1.57) * 1.15);
    socket.scale.y = 1.7; socket.visible = false; scene.add(socket);
    colliders.push({ x: nx, z: nz, r: .55 });
    const node = { i, x: nx, z: nz, angle: a, thawed: false, disc, shell, light, glow, socket, houses: [], thawT: 0 };
    nodes.push(node);
    // two houses per district, further out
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
  // treasures: chest in district 1, cup in district 4
  const tDefs = [
    { model: 'treasure', district: 1, h: 1.7, name: 'Festive Treasure Chest', zh: '节日宝藏箱' },
    { model: 'red_cup', district: 4, h: 1.25, name: 'Cocoa of Celebration', zh: '庆典可可杯' },
  ];
  for (const def of tDefs) {
    const a = def.district / DISTRICTS * Math.PI * 2 + .32 + .52;
    const x = Math.cos(a) * 16.4, z = Math.sin(a) * 16.4;
    const obj = fitHeight(await loadModel(def.model), def.h);
    obj.position.set(x, 0, z); obj.rotation.y = -a + Math.PI / 2; scene.add(obj);
    const shell = new THREE.Mesh(new THREE.SphereGeometry(1.35, 18, 14), M.ice.clone());
    shell.scale.y = .82; shell.position.set(x, .95, z); scene.add(shell);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(), color: 0xffd9a0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.setScalar(3.4); glow.position.set(x, 1.2, z); scene.add(glow);
    colliders.push({ x, z, r: 1.15 });
    treasures.push({ ...def, x, z, obj, shell, glow, freed: false, collected: false, baseY: obj.position.y });
  }
  // shards scattered
  const shardGeo = new THREE.OctahedronGeometry(.3);
  for (let i = 0; i < 14; i++) {
    const a = rnd() * Math.PI * 2, r = 5.5 + rnd() * 16;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (colliders.some(c => Math.hypot(c.x - x, c.z - z) < c.r + .8)) { i--; continue; }
    const m = new THREE.Mesh(shardGeo, M.crystalGlow.clone());
    m.scale.y = 1.8; m.position.set(x, .75, z); scene.add(m);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(), color: 0xffb45e, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.setScalar(1.7); glow.position.copy(m.position); scene.add(glow);
    shards.push({ x, z, mesh: m, glow, taken: false, phase: rnd() * 6 });
  }
}
function glowTexture() {
  if (_glowTex) return _glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(.35, 'rgba(255,220,170,.55)'); grad.addColorStop(1, 'rgba(255,200,130,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  _glowTex = new THREE.CanvasTexture(c); return _glowTex;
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
  heading: Math.PI, moving: false, moveMag: 0, mixer: null, actions: {}, currentAction: null, actionLock: 0 };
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
  // staff gripped in the left hand bone, so it follows arm swing / interact / celebrate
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
  wind() { // soft cavern wind loop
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
};

/* ---------- game state ---------- */
const TIME_LIMIT = 180;
const state = {
  phase: 'loading', // loading | ready | playing | won | lost
  shards: 0, thawed: 0, treasures: 0, timeLeft: TIME_LIMIT, elapsed: 0,
  startedAt: 0,
};
const $ = id => document.getElementById(id);
const els = {
  hud: $('hud'), shards: $('hud-shards'), thawed: $('hud-thawed'), treasures: $('hud-treasures'),
  time: $('hud-time'), timerBox: document.querySelector('.timer'), objective: $('objective'),
  prompt: $('prompt'), toast: $('toast'), touch: $('touch'),
  start: $('screen-start'), end: $('screen-end'), loading: $('loading'),
};
function fmtTime(s) { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
function updateHUD() {
  els.shards.textContent = state.shards;
  els.thawed.textContent = `${state.thawed}/${DISTRICTS}`;
  els.treasures.textContent = `${state.treasures}/${treasures.length}`;
  els.time.textContent = fmtTime(state.timeLeft);
  els.timerBox.classList.toggle('urgent', state.timeLeft <= 30 && state.phase === 'playing');
}
let toastTimer = 0;
function toast(msg, ms = 2600) {
  els.toast.textContent = msg; els.toast.classList.remove('hidden'); els.toast.style.opacity = 1;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { els.toast.style.opacity = 0; setTimeout(() => els.toast.classList.add('hidden'), 420); }, ms);
}
function setObjective(en, zh) { els.objective.innerHTML = `${en}<span>${zh}</span>`; }

/* ---------- input ---------- */
const keys = new Set();
addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  keys.add(e.key.toLowerCase());
  if ((e.key === 'e' || e.key === 'E' || e.key === ' ') && state.phase === 'playing') interact();
  if (e.key === 'Enter' && state.phase === 'ready') startGame();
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
  $('btn-interact').addEventListener('pointerdown', e => { e.preventDefault(); if (state.phase === 'playing') interact(); });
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

/* ---------- gameplay ---------- */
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
    if (!t.freed || t.collected) continue;
    const d = Math.hypot(t.x - player.pos.x, t.z - player.pos.z);
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}
function interact() {
  if (state.finalReady && Math.hypot(player.pos.x, player.pos.z) < 4.6) { winGame(); return; }
  const t = nearestTreasure();
  if (t) { collectTreasure(t); return; }
  const n = nearestNode();
  if (!n) return;
  if (state.shards < 1) {
    AudioFX.denied();
    toast('You need a warming-crystal shard ◆  需要一枚暖晶碎片');
    return;
  }
  state.shards--; thawNode(n); updateHUD();
}
function thawNode(n) {
  n.thawed = true; n.thawT = 0.0001; state.thawed++;
  n.socket.visible = true;
  playOnce('Interact');
  AudioFX.thaw();
  burst(n.x, 2.6, n.z, 0xbfe3f2, 55, 4.2, 1.0, .15);       // ice shards
  burst(n.x, 3.1, n.z, 0xffc478, 60, 3.4, 1.35, .17);      // warm sparks
  if (!reducedMotion) shake = Math.max(shake, .16);
  for (const h of n.houses) {
    for (const wm of h.windows) { wm.color.set(0xffc478); wm.emissive.set(0xff9a2e); wm.emissiveIntensity = 1.5; }
    h.group.traverse(o => { if (o.name === 'icicle') o.visible = false; });
  }
  for (const t of treasures) {
    if (t.district === n.i && !t.freed) {
      t.freed = true;
      burst(t.x, 1.4, t.z, 0xbfe3f2, 45, 3.6, 1.0, .15);
      toast(`A treasure is freed from the ice! ♛  宝藏解封了`, 3200);
    }
  }
  if (state.thawed < DISTRICTS) {
    toast(`District thawed! ${state.thawed}/${DISTRICTS}  街区解冻`);
    setObjective(`Thaw the remaining ${DISTRICTS - state.thawed} districts.`,
      `还剩 ${DISTRICTS - state.thawed} 个街区，继续收集暖晶点亮路灯。`);
  }
  updateHUD();
  if (state.thawed >= DISTRICTS) {
    state.finalReady = true;
    toast('All districts thawed! Return to the great crystal ✦  回到中央大暖晶', 4200);
    setObjective('Return to the great warming crystal and light it.', '回到中央大暖晶，按 E 点亮它，敲响节日钟声。');
  }
}
function collectTreasure(t) {
  t.collected = true; state.treasures++;
  playOnce('Interact');
  AudioFX.treasure();
  burst(t.x, 1.5, t.z, 0xffd9a0, 80, 4.6, 1.4, .18);
  toast(`${t.name} freed! ♛ ${t.zh}`, 3200);
  updateHUD();
}
function grade() {
  if (state.phase !== 'won') return state.thawed >= 4 ? 'C' : '—';
  const t = state.elapsed;
  if (t <= 95 && state.treasures === treasures.length) return 'S';
  if (t <= 125) return 'A';
  if (t <= 155) return 'B';
  return 'C';
}
function endScreen(won) {
  $('end-kicker').textContent = won ? 'The festival bell tolls · 节日钟声敲响' : 'The bell tolls too soon · 钟声提前敲响';
  $('end-title').textContent = won ? 'The City Glows Again' : 'The Frost Lingers';
  $('end-subtitle').textContent = won ? '地下城重新亮起来了' : '寒冰还没有完全退去，再试一次';
  $('end-grade').textContent = grade();
  $('end-districts').textContent = `${state.thawed}/${DISTRICTS}`;
  $('end-treasures').textContent = `${state.treasures}/${treasures.length}`;
  $('end-time').textContent = fmtTime(state.elapsed);
  els.end.classList.remove('hidden');
  els.touch.classList.add('hidden');
  els.prompt.classList.add('hidden');
}
function winGame() {
  if (state.phase !== 'playing') return;
  state.phase = 'won';
  playOnce('Celebrate');
  AudioFX.bell();
  // central crystal erupts with light
  let fw = 0;
  const iv = setInterval(() => {
    const a = rnd() * Math.PI * 2, r = 4 + rnd() * 13;
    burst(Math.cos(a) * r, 7 + rnd() * 5, Math.sin(a) * r,
      [0xffc478, 0xff8c5a, 0x9fe0ff, 0xffd9ec][fw % 4], 85, 5.4, 1.7, .19);
    if (++fw >= 9) clearInterval(iv);
  }, 340);
  burst(0, 4.6, 0, 0xffb45e, 160, 6.5, 1.9, .2);
  if (!reducedMotion) shake = Math.max(shake, .22);
  setObjective('The underground city glows again. 地下城重新亮起来了。', '');
  setTimeout(() => endScreen(true), 2100);
}
function loseGame() {
  if (state.phase !== 'playing') return;
  state.phase = 'lost';
  AudioFX.bell();
  endScreen(false);
}
function startGame() {
  if (state.phase !== 'ready') return;
  AudioFX.init();
  state.phase = 'playing';
  state.startedAt = performance.now();
  els.start.classList.add('hidden');
  els.hud.classList.remove('hidden');
  if (isTouch) els.touch.classList.remove('hidden');
  updateHUD();
  toast('Gather the glowing shards ◆  收集发光的暖晶碎片', 3000);
}
$('btn-start').addEventListener('click', startGame);
$('btn-restart').addEventListener('click', () => location.href = location.pathname + '?autostart=1');
$('btn-mute').addEventListener('click', e => {
  AudioFX.muted = !AudioFX.muted;
  e.currentTarget.classList.toggle('muted', AudioFX.muted);
  if (AudioFX.master) AudioFX.master.gain.value = AudioFX.muted ? 0 : .8;
});

/* ---------- per-frame update ---------- */
const clock = new THREE.Clock();
let stepAcc = 0;
function update(dt, t) {
  // player movement
  if (state.phase === 'playing') {
    const iv = inputVector();
    player.moving = iv.mag > .08;
    player.moveMag = iv.mag;
    if (player.moving) {
      const speed = 6.4 * iv.mag;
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
    // collisions
    const rr = Math.hypot(player.pos.x, player.pos.z);
    if (rr > WORLD_R - .8) { player.pos.x *= (WORLD_R - .8) / rr; player.pos.z *= (WORLD_R - .8) / rr; }
    for (const c of colliders) {
      const dx = player.pos.x - c.x, dz = player.pos.z - c.z;
      const d = Math.hypot(dx, dz), min = c.r + .42;
      if (d < min && d > .0001) { player.pos.x = c.x + dx / d * min; player.pos.z = c.z + dz / d * min; }
    }
    // timer
    state.elapsed += dt;
    state.timeLeft = Math.max(0, TIME_LIMIT - state.elapsed);
    if (Math.ceil(state.timeLeft) !== Math.ceil(state.timeLeft + dt)) updateHUD();
    if (state.timeLeft <= 0) loseGame();
    // shard pickup
    for (const s of shards) {
      if (s.taken) continue;
      if (Math.hypot(s.x - player.pos.x, s.z - player.pos.z) < 1.05) {
        s.taken = true; s.mesh.visible = false; s.glow.visible = false;
        state.shards++; AudioFX.pickup();
        burst(s.x, 1, s.z, 0xffc478, 26, 2.6, .8, .14);
        updateHUD();
      }
    }
  }
  // skeletal animation: Idle / Walk loops, Interact / Celebrate one-shots
  if (!player.body) { updatePrompt(); return; }
  if (player.mixer) {
    if (player.actionLock > 0) player.actionLock -= dt;
    else if (state.phase !== 'won') setAction(player.moving && state.phase === 'playing' ? 'Walk' : 'Idle');
    if (player.actions.Walk) player.actions.Walk.timeScale = .75 + player.moveMag * .65;
    player.mixer.update(dt);
  }
  player.group.position.copy(player.pos);
  player.group.rotation.y = player.heading;

  // shards idle motion
  for (const s of shards) {
    if (s.taken) continue;
    s.mesh.rotation.y += dt * 2.2;
    s.mesh.position.y = .75 + Math.sin(t * 2.4 + s.phase) * .16;
    s.glow.position.y = s.mesh.position.y;
    s.glow.material.opacity = .42 + Math.sin(t * 3 + s.phase) * .16;
  }
  // nodes thaw animation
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
  // central crystal
  const centralK = state.phase === 'won' ? 1 : warmFrac;
  if (centralShell) {
    centralShell.material.opacity = .26 * (1 - centralK);
    centralShell.visible = centralK < .98;
  }
  if (centralLight) centralLight.intensity = 6 + centralK * 46 + Math.sin(t * 2.2) * 2.5;
  if (centralCrystal) centralCrystal.rotation.y += dt * (state.phase === 'won' ? .25 : .03);
  // treasures
  for (const tr of treasures) {
    const target = tr.freed ? 0 : .26;
    tr.shell.material.opacity += (target - tr.shell.material.opacity) * Math.min(1, dt * 2.4);
    tr.shell.visible = tr.shell.material.opacity > .02;
    tr.glow.material.opacity = tr.freed && !tr.collected ? .55 + Math.sin(t * 3.2) * .2 : 0;
    if (tr.freed && !tr.collected) tr.obj.position.y = tr.baseY + Math.sin(t * 2) * .07;
    if (tr.collected) { tr.obj.rotation.y += dt * 1.4; tr.obj.position.y += dt * .5; tr.obj.scale.multiplyScalar(1 - dt * .8); }
  }
  // snow
  const sp = snowGeo.attributes.position;
  for (let i = 0; i < SNOW_N; i++) {
    sp.array[i * 3 + 1] -= dt * (1.1 + (i % 5) * .22);
    sp.array[i * 3] += Math.sin(t * .8 + i) * dt * .35;
    if (sp.array[i * 3 + 1] < 0) sp.array[i * 3 + 1] = 20;
  }
  sp.needsUpdate = true;
  snow.material.opacity = lerp(.75, .3, warmFrac);
  updateBursts(dt);

  // camera follow
  const portrait = camera.aspect < .85;
  const camOff = portrait ? new THREE.Vector3(0, 18.5, 16) : new THREE.Vector3(0, 12.5, 14.5);
  const focus = state.phase === 'ready' || state.phase === 'loading'
    ? new THREE.Vector3(0, 1.2, 2) : player.pos.clone().add(new THREE.Vector3(0, 1.1, 0));
  const desired = focus.clone().add(camOff);
  if (state.phase === 'ready' || state.phase === 'loading') {
    const a = t * .07;
    desired.set(Math.sin(a) * 19, 11.5, Math.cos(a) * 19);
  }
  if (params.has('tune')) {
    focus.copy(player.pos).add(new THREE.Vector3(0, 1, 0));
    desired.copy(player.pos).add(new THREE.Vector3(2.4, 1.8, -4.8));
  }
  camera.position.lerp(desired, Math.min(1, dt * (state.phase === 'playing' ? 3.2 : 1.4)));
  camTarget.lerp(focus, Math.min(1, dt * 4));
  if (shake > .001) {
    camera.position.x += (Math.random() - .5) * shake;
    camera.position.y += (Math.random() - .5) * shake;
    shake *= Math.pow(.02, dt);
  }
  camera.lookAt(camTarget);

  // world prompt
  updatePrompt();
}
function lerp(a, b, k) { return a + (b - a) * k; }
function easeOut(x) { return 1 - Math.pow(1 - x, 3); }

const promptVec = new THREE.Vector3();
function updatePrompt() {
  if (state.phase !== 'playing') { els.prompt.classList.add('hidden'); return; }
  const t = nearestTreasure(), n = t ? null : nearestNode();
  let html = null, wx = 0, wy = 0, wz = 0;
  if (state.finalReady && Math.hypot(player.pos.x, player.pos.z) < 4.6) {
    html = `<b>${isTouch ? '✦' : 'E'}</b>Light the great crystal 点亮大暖晶`; wx = 0; wy = 6.6; wz = 0;
  } else
  if (t) { html = `<b>${isTouch ? '✦' : 'E'}</b>Free the treasure 收集宝藏`; wx = t.x; wy = 2.6; wz = t.z; }
  else if (n) {
    html = state.shards > 0
      ? `<b>${isTouch ? '✦' : 'E'}</b>Place a warming crystal 安放暖晶`
      : `Frozen lamp — needs a shard ◆ 需要暖晶碎片`;
    wx = n.x; wy = 4.3; wz = n.z;
  }
  if (!html) { els.prompt.classList.add('hidden'); return; }
  promptVec.set(wx, wy, wz).project(camera);
  if (promptVec.z > 1) { els.prompt.classList.add('hidden'); return; }
  els.prompt.innerHTML = html;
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
  els.start.classList.add('hidden');
  camera.position.set(player.pos.x + 2.4, 1.8, player.pos.z - 4.8);
  camTarget.copy(player.pos).add(new THREE.Vector3(0, 1, 0));
  const panel = document.createElement('div');
  panel.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:99;background:rgba(16,24,40,.92);' +
    'color:#f3e5c8;padding:12px 14px;border-radius:12px;font:13px/1.5 sans-serif;width:250px;max-width:80vw';
  panel.innerHTML = '<b>木杖位置调整</b><div id="tune-poses" style="margin:6px 0"></div><div id="tune-sliders"></div>' +
    '<div id="tune-read" style="margin-top:6px;word-break:break-all"></div>' +
    '<button id="tune-copy" style="margin-top:6px;padding:6px 12px;border-radius:8px;border:0;background:#ffb45e;font-weight:700">复制参数发给 ker</button>';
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
    try { await navigator.clipboard.writeText(JSON.stringify(STAFF_TUNE)); e.target.textContent = '已复制，去聊天粘贴'; }
    catch { e.target.textContent = '复制失败，截图发我'; }
  };
}

/* ---------- boot ---------- */
const bootT = performance.now();
(async () => {
  try {
    await buildCity();
    await buildPlayer();
    renderer.compile(scene, camera); // compile all shader programs during loading, not mid-game
    state.phase = 'ready';
    els.loading.textContent = 'The cavern is ready. 洞窟已就绪';
    camera.position.set(0, 11.5, 19);
    camTarget.set(0, 1.2, 2);
    if (params.has('tune')) buildTunePanel();
    updateHUD();
    if (params.has('autostart')) startGame();
    if (params.get('debug') === 'win') { startGame(); state.shards = 99; nodes.forEach(n => thawNode(n)); }
  } catch (err) {
    els.loading.textContent = 'Failed to load models: ' + err.message;
    console.error(err);
  }
})();

/* test hooks */
window.__game = {
  state, player, nodes, treasures, shards, keys,
  get fps() { return fps; },
  get anim() { return player.currentAction ? player.currentAction.getClip().name : null; },
  clips: () => Object.keys(player.actions),
  loadMs: () => Math.round(performance.now() - bootT),
  start: startGame,
  teleport(x, z) { player.pos.set(x, 0, z); },
  giveShards(n) { state.shards += n; updateHUD(); },
  interact,
  thawAll() { state.shards = 99; nodes.filter(n => !n.thawed).forEach(n => { state.shards--; thawNode(n); }); },
};

loop();
