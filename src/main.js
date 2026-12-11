import * as THREE from 'three';
import { World, BUILD_MAX, BUILD_MIN, WORLD_HEIGHT } from './world.js';
import { ChunkManager } from './chunkmesher.js';
import { Electronics } from './electronics.js';
import { Player } from './player.js';
import { Input } from './input.js';
import { UI } from './ui.js';
import { Crafting } from './crafting.js';
import { B, BLOCKS, ITEM_TO_BLOCK, ITEM_NAMES } from './blocks.js';

const fatalEl = document.getElementById('fatal');
function fatal(msg) {
  fatalEl.textContent = msg;
  fatalEl.classList.remove('hidden');
}
window.addEventListener('error', (e) => fatal('Error: ' + e.message));
window.addEventListener('unhandledrejection', (e) => {
  fatal('Error: ' + (e.reason && e.reason.message ? e.reason.message : e.reason));
});

const SKY = 0x87b5d8;
const FOG_NEAR = 20;
const FOG_FAR = 55;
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
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth || 360, window.innerHeight || 640);
document.getElementById('app').appendChild(renderer.domElement);
renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  fatal('La GPU se quedó sin memoria. Reiniciando…');
  setTimeout(() => location.reload(), 1500);
});

const hemi = new THREE.HemisphereLight(0xdfeaff, 0x5a5040, 1.05);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2d8, 1.1);
sun.position.set(60, 90, 30);
scene.add(sun);

const world = new World();
world.generate();

const cm = new ChunkManager(scene, world);
cm.syncMotors();

const player = new Player(world, camera);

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
  onJump: (down) => { player.wantJump = down; },
  onDescend: (down) => { player.wantDown = down; },
  onToggleFly: () => toggleFly(),
  onCraft: () => crafting.toggle()
});

const crafting = new Crafting(inventory, (m) => ui.toast(m));

const electronics = new Electronics(world, cm, () => {
  ui.toast('¡BOOM!');
});

world.listeners.push((x, y, z) => {
  cm.markDirty(x, z);
  cm.syncMotors();
});

function toggleFly() {
  const flying = player.toggleFly();
  ui.setFlyVisible(flying);
  ui.toast(flying ? 'Modo vuelo ON' : 'Modo vuelo OFF');
}

function doPlace() {
  const hit = world.raycast(player.eyePosition(), player.lookDirection(), REACH);
  if (!hit) return;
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
  if ((inventory[selectedItem] || 0) <= 0) {
    ui.toast('Sin ' + ITEM_NAMES[selectedItem]);
    return;
  }
  inventory[selectedItem]--;
  world.set(x, y, z, blockId);
  ui.refreshInventory(inventory);
  if (crafting.isOpen()) crafting.render();
}

function doBreak() {
  const hit = world.raycast(player.eyePosition(), player.lookDirection(), REACH);
  if (!hit) return;
  const def = BLOCKS[hit.id];
  if (!def) return;
  if (hit.y <= 0) {
    ui.toast('El lecho de roca es indestructible');
    return;
  }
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

ui.refreshInventory(inventory);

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
    if (document.fullscreenElement) return;
    document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => {
      try { screen.orientation.lock('landscape').catch(() => {}); } catch (err) {}
      fit();
    }).catch(() => {});
  } catch (e) {}
}
window.addEventListener('pointerdown', requestImmersive, { once: true });

requestAnimationFrame(loop);
setTimeout(() => ui.toast('Toca la pantalla para pantalla completa'), 600);
setTimeout(() => ui.toast('Tocar = colocar · Mantener = romper'), 3200);
