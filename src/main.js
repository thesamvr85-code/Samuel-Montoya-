import * as THREE from 'three';
import { World, BUILD_MAX, BUILD_MIN, WORLD_HEIGHT } from './world.js';
import { ChunkManager } from './chunkmesher.js';
import { Electronics } from './electronics.js';
import { Player } from './player.js';
import { Input } from './input.js';
import { UI } from './ui.js';
import { Crafting } from './crafting.js';
import { B, BLOCKS, ITEM_TO_BLOCK, ITEM_NAMES, INFINITE_ITEMS, ITEM_COLORS } from './blocks.js';
import { createRobot, updateRobot } from './robot.js';
import { Sfx } from './sfx.js';

const fatalEl = document.getElementById('fatal');
function fatal(msg) {
  fatalEl.textContent = msg;
  fatalEl.classList.remove('hidden');
}
window.addEventListener('error', (e) => fatal('Error: ' + e.message));
window.addEventListener('unhandledrejection', (e) => {
  fatal('Error: ' + (e.reason && e.reason.message ? e.reason.message : e.reason));
});

const SKY = 0x7cc4f2;
const FOG_NEAR = 25;
const FOG_FAR = 62;
const TICK_RATE = 10;
const REACH = 7;

const scene = new THREE.Scene();
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, FOG_NEAR, FOG_FAR);

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 300);
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
} catch (e) {
  fatal('Tu dispositivo no soporta WebGL. Actualiza Android System WebView.');
  throw e;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth || 360, window.innerHeight || 640);
document.getElementById('app').appendChild(renderer.domElement);
renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  fatal('La GPU se quedó sin memoria. Reiniciando…');
  setTimeout(() => location.reload(), 1500);
});

const hemi = new THREE.HemisphereLight(0xe8f4ff, 0x6b5c42, 1.15);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff3d9, 1.35);
sun.position.set(60, 100, 40);
scene.add(sun);

function createClouds() {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
  const total = 56;
  const mesh = new THREE.InstancedMesh(geo, mat, total);
  mesh.frustumCulled = false;
  const m = new THREE.Matrix4();
  let i = 0;
  for (let c = 0; c < 16 && i < total; c++) {
    const cx = 50 + (Math.random() - 0.5) * 320;
    const cz = 50 + (Math.random() - 0.5) * 320;
    const cy = 56 + Math.random() * 16;
    const puffs = 3 + Math.floor(Math.random() * 2);
    for (let p = 0; p < puffs && i < total; p++, i++) {
      m.makeScale(5 + Math.random() * 6, 1.4, 3.5 + Math.random() * 4);
      m.setPosition(cx + (Math.random() - 0.5) * 7, cy, cz + (Math.random() - 0.5) * 6);
      mesh.setMatrixAt(i, m);
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
  scene.add(mesh);
}
createClouds();

const world = new World();
world.generate();

const robot = createRobot();
scene.add(robot.group);

const cm = new ChunkManager(scene, world);
cm.syncMotors();

const player = new Player(world, camera);

const music = new Audio('./sound/liacraft-theme.wav');
music.loop = true;
music.volume = 0.3;
let musicOn = true;

const sfx = new Sfx();

const unlocked = new Set(INFINITE_ITEMS);

const inventory = {
  tierra: 12,
  piedra: 8,
  madera: 6,
  cobre: 6,
  vidrio: 0,
  silicio: 0,
  antorcha: 2,
  tnt: 1,
  motor: 0,
  pantalla: 0,
  repetidor: 0,
  chip: 0,
  cable: 0,
  mineral_cobre: 0,
  arena: 0,
  nieve: 0
};

let selectedItem = 'tierra';

const ui = new UI({
  onSelectHotbar: (item) => { selectedItem = item; },
  onSelectComponent: (item) => { selectedItem = item; },
  onJump: (down) => {
    player.wantJump = down;
    if (down && !player.flying) sfx.jump();
  },
  onDescend: (down) => { player.wantDown = down; },
  onToggleFly: () => toggleFly(),
  onToggleCamera: () => {
    player.thirdPerson = !player.thirdPerson;
    ui.setCameraLabel(player.thirdPerson);
    ui.toast(player.thirdPerson ? 'Cámara: 3ª persona' : 'Cámara: 1ª persona');
    sfx.click();
  },
  onToggleMusic: () => {
    musicOn = !musicOn;
    ui.setMusicLabel(musicOn);
    if (musicOn) music.play().catch(() => {});
    else music.pause();
  },
  onSpawn: () => {
    player.spawn();
    ui.toast('De vuelta al spawn');
    ui.closeMenu();
    sfx.click();
  },
  onMaterials: () => {
    document.getElementById('materials-panel').classList.remove('hidden');
    ui.closeMenu();
    sfx.click();
  },
  onMenuClick: () => sfx.click(),
  onCraft: () => {
    crafting.toggle();
    ui.closeMenu();
    sfx.click();
  }
});

const crafting = new Crafting(inventory, (m) => ui.toast(m));

const electronics = new Electronics(world, cm, () => {
  ui.toast('¡BOOM!');
  sfx.explode();
});

world.listeners.add((x, y, z) => {
  cm.markDirty(x, z);
  cm.syncMotors();
});

function toggleFly() {
  const flying = player.toggleFly();
  ui.setFlyVisible(flying);
  ui.toast(flying ? 'Modo vuelo ON' : 'Modo vuelo OFF');
}

function doPlace() {
  const hit = world.raycast(player.aimOrigin(), player.lookDirection(), REACH + 4);
  if (!hit) return;
  if (hit.id === B.SWITCH) {
    const k = hit.x + ',' + hit.y + ',' + hit.z;
    const on = !world.switches.get(k);
    world.switches.set(k, on);
    sfx.click();
    ui.toast('Interruptor: ' + (on ? 'ON ⚡' : 'OFF'));
    return;
  }
  const blockId = ITEM_TO_BLOCK[selectedItem];
  if (blockId === undefined) return;
  const x = hit.x + hit.nx;
  const y = hit.y + hit.ny;
  const z = hit.z + hit.nz;
  if (y < 0 || y >= WORLD_HEIGHT) return;
  if (x < BUILD_MIN || x > BUILD_MAX || z < BUILD_MIN || z > BUILD_MAX) {
    ui.toast('Límite del mundo 256×256');
    return;
  }
  if (world.get(x, y, z) !== B.AIR) return;
  if (BLOCKS[blockId].solid && player.intersectsBlock(x, y, z)) return;
  const infinite = unlocked.has(selectedItem);
  if (!infinite && (inventory[selectedItem] || 0) <= 0) {
    ui.toast('Sin ' + ITEM_NAMES[selectedItem]);
    return;
  }
  if (!infinite) inventory[selectedItem]--;
  sfx.place();
  world.set(x, y, z, blockId);
  ui.refreshInventory(inventory);
  if (crafting.isOpen()) crafting.render();
}

function doBreak() {
  const hit = world.raycast(player.aimOrigin(), player.lookDirection(), REACH + 4);
  if (!hit) return;
  const def = BLOCKS[hit.id];
  if (!def) return;
  if (hit.y <= 0) {
    ui.toast('El lecho de roca es indestructible');
    return;
  }
  sfx.break();
  world.set(hit.x, hit.y, hit.z, B.AIR);
  if (hit.id === B.MINERAL) {
    inventory.mineral_cobre += 1;
    inventory.piedra += 1;
    ui.toast('+1 Mineral de cobre');
  } else if (def.drop) {
    inventory[def.drop] = (inventory[def.drop] || 0) + 1;
    ui.toast('+1 ' + ITEM_NAMES[def.drop]);
  }
  ui.refreshInventory(inventory);
  if (crafting.isOpen()) crafting.render();
}

const input = new Input({
  onLook: (dx, dy) => {
    player.yaw -= dx * 0.005;
    player.pitch -= dy * 0.005;
    const lim = Math.PI / 2 - 0.05;
    player.pitch = Math.max(-lim, Math.min(lim, player.pitch));
  },
  onAction: (action) => {
    if (action === 'place') doPlace();
    else if (action === 'break') doBreak();
    else if (action === 'jump-press') player.wantJump = true;
    else if (action === 'jump-release') player.wantJump = false;
    else if (action === 'toggle-fly') toggleFly();
    else if (action === 'craft') crafting.toggle();
  },
  onMove: (x, y) => {
    player.move.x = x;
    player.move.y = y;
  },
  onSelect: (i) => {
    const slots = document.querySelectorAll('#hotbar .slot');
    if (slots[i]) slots[i].click();
  }
});

ui.refreshInventory(inventory, unlocked);

const QUALITIES = [
  { name: 'Alta', ratio: 2, chunks: 4, fogFar: 78 },
  { name: 'Media', ratio: 1.5, chunks: 3, fogFar: 62 },
  { name: 'Baja', ratio: 1, chunks: 3, fogFar: 48 }
];
let qualityIndex = 0;

function applyQuality() {
  const q = QUALITIES[qualityIndex];
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.ratio));
  cm.renderChunks = q.chunks;
  scene.fog.far = q.fogFar;
  fit();
  const labels = ['set-quality', 'menu-quality'];
  labels.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = 'Calidad: ' + q.name;
  });
}

const MATERIAL_ITEMS = Object.keys(ITEM_TO_BLOCK);
const matGrid = document.getElementById('materials-grid');
MATERIAL_ITEMS.forEach((item) => {
  const cell = document.createElement('button');
  cell.className = 'mat-cell';
  const sw = document.createElement('div');
  sw.className = 'swatch';
  sw.style.background = '#' + (ITEM_COLORS[item] || 0xffffff).toString(16).padStart(6, '0');
  const label = document.createElement('span');
  label.textContent = ITEM_NAMES[item];
  cell.appendChild(sw);
  cell.appendChild(label);
  cell.addEventListener('click', () => {
    unlocked.add(item);
    selectedItem = item;
    ui.refreshInventory(inventory, unlocked);
    document.getElementById('materials-panel').classList.add('hidden');
    ui.toast(item + ' seleccionado (∞)');
    sfx.click();
  });
  matGrid.appendChild(cell);
});
document.getElementById('btn-mat-close').addEventListener('click', () => {
  document.getElementById('materials-panel').classList.add('hidden');
  sfx.click();
});

let started = false;

function startGame() {
  if (started) return;
  started = true;
  document.getElementById('start-screen').classList.add('hidden');
  document.getElementById('settings-screen').classList.add('hidden');
  if (musicOn) music.play().catch(() => {});
  requestAnimationFrame(loop);
  setTimeout(() => ui.toast('Toca la pantalla para pantalla completa'), 800);
  setTimeout(() => ui.toast('Coloca un Interruptor y tócalo para dar energía ⚡'), 3400);
}

document.getElementById('btn-play').addEventListener('click', () => {
  sfx.click();
  startGame();
});
document.getElementById('btn-settings').addEventListener('click', () => {
  sfx.click();
  document.getElementById('settings-screen').classList.remove('hidden');
});
document.getElementById('set-back').addEventListener('click', () => {
  sfx.click();
  document.getElementById('settings-screen').classList.add('hidden');
});
document.getElementById('set-quality').addEventListener('click', () => {
  sfx.click();
  qualityIndex = (qualityIndex + 1) % QUALITIES.length;
  applyQuality();
});
document.getElementById('set-camera').addEventListener('click', () => {
  sfx.click();
  player.thirdPerson = !player.thirdPerson;
  ui.setCameraLabel(player.thirdPerson);
  document.getElementById('set-camera').textContent = 'Cámara: ' + (player.thirdPerson ? '3ª persona' : '1ª persona');
});
document.getElementById('set-music').addEventListener('click', () => {
  musicOn = !musicOn;
  ui.setMusicLabel(musicOn);
  document.getElementById('set-music').textContent = 'Música: ' + (musicOn ? 'ON' : 'OFF');
  if (musicOn && started) music.play().catch(() => {});
  if (!musicOn) music.pause();
});

function fit() {
  const w = Math.max(1, window.innerWidth || document.documentElement.clientWidth || 360);
  const h = Math.max(1, window.innerHeight || document.documentElement.clientHeight || 640);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}
window.addEventListener('resize', fit);
window.addEventListener('orientationchange', () => setTimeout(fit, 250));
fit();

let last = performance.now();
let tickAcc = 0;
let renderBroken = false;
let frameCount = 0;

function loop(now) {
  requestAnimationFrame(loop);
  if (renderBroken) return;
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;

  try {
    const km = input.keyboardMove();
    if (km.x !== 0 || km.y !== 0) {
      player.move.x = km.x;
      player.move.y = km.y;
    } else if (!input.touchMoving) {
      player.move.x = 0;
      player.move.y = 0;
    }

    player.update(dt);
    updateRobot(robot, player, dt);
    cm.update(player.pos.x, player.pos.z);

    tickAcc += dt;
    while (tickAcc >= 1 / TICK_RATE) {
      tickAcc -= 1 / TICK_RATE;
      electronics.tick();
    }
    cm.spinMotors(dt);

    frameCount++;
    if (frameCount % 60 === 0) {
      const cw = renderer.domElement.clientWidth;
      const ch = renderer.domElement.clientHeight;
      if (cw !== window.innerWidth || ch !== window.innerHeight) fit();
    }

    renderer.render(scene, camera);
  } catch (e) {
    renderBroken = true;
    fatal('Error de render: ' + e.message);
  }
}

function requestImmersive() {
  try {
    if (musicOn && started) music.play().catch(() => {});
    if (document.fullscreenElement) return;
    document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => {
      try { screen.orientation.lock('landscape').catch(() => {}); } catch (err) {}
      fit();
    }).catch(() => {});
  } catch (e) {}
}
window.addEventListener('pointerdown', requestImmersive, { once: true });

applyQuality();
