import * as THREE from 'three';
import { BLOCK, BLOCKS, TOOLS, FOOD, nameOf, iconOf, colorOf, UNBREAKABLE } from './blocks.js';
import { RECIPES, SMELTING, canCraft, doCraft, canSmelt, doSmelt } from './crafting.js';
import { World } from './world.js';
import { Sky } from './sky.js';
import { Audio } from './audio.js';
import { Mobs } from './entities.js';

const WALK = 4.317;
const GRAVITY = 32;
const JUMP_V = 9.0;
const TERMINAL = -40;
const MAX_HEALTH = 20;
const MAX_HUNGER = 20;

const state = {
  playing: false,
  dead: false,
  time: 150,
  broken: 0,
  placed: 0,
  selected: 0,
  hotbar: [BLOCK.DIRT, BLOCK.STONE, BLOCK.WOOD, BLOCK.PLANKS],
  inventory: {},
  yaw: 0,
  pitch: 0,
  onGround: false,
  peakY: 0,
  stepTimer: 0,
  health: MAX_HEALTH,
  hunger: MAX_HUNGER,
  hungerTimer: 0,
  regenTimer: 0,
  starveTimer: 0,
  mining: null,
  mineT: 0,
  vel: new THREE.Vector3()
};

state.inventory[BLOCK.DIRT] = 16;
state.inventory[BLOCK.PLANKS] = 8;
state.inventory[BLOCK.TORCH] = 0;
delete state.inventory[BLOCK.TORCH];

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.Fog(0x87ceeb, 18, 42);
const camera = new THREE.PerspectiveCamera(75, 1, 0.1, 90);

const player = { x: 0.5, y: 8, z: 0.5 };
const world = new World();
world.buildMeshes(scene);
const blockMaterials = world.group.children.map(m => m.material);

const sky = new Sky(scene);
const sfx = new Audio();
const mobs = new Mobs(scene, world);
mobs.hooks = {
  hiss: () => sfx.hiss(),
  explode: (x, y, z, r) => explode(x, y, z, r),
  shoot: (x, y, z, tx, ty, tz) => mobs.shootArrow(x, y, z, tx, ty, tz),
  bow: () => sfx.bow()
};

const TRACKS = ['sound/theme.wav', 'sound/sunrise.wav', 'sound/cave.wav', 'sound/battle.wav', 'sound/night.wav', 'sound/credits.wav'];
let trackIdx = 0;
const music = document.getElementById('theme');
music.addEventListener('ended', () => {
  if (!state.playing) return;
  trackIdx = (trackIdx + 1) % TRACKS.length;
  music.src = TRACKS[trackIdx];
  music.play().catch(() => {});
});

let lastNightF = 0;
let toastTimer = null;
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2500);
}

function explode(cx, cy, cz, r) {
  const H = world.half;
  for (let x = Math.floor(cx - r); x <= Math.floor(cx + r); x++) {
    for (let y = Math.max(1, Math.floor(cy - r)); y <= Math.floor(cy + r); y++) {
      for (let z = Math.floor(cz - r); z <= Math.floor(cz + r); z++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy, z + 0.5 - cz);
        if (d > r) continue;
        const b = world.get(x, y, z);
        if (!b || b === BLOCK.BEDROCK || b === BLOCK.WATER) continue;
        if (b === BLOCK.TNT) {
          world.set(x, y, z, BLOCK.AIR);
          setTimeout(() => explode(x + 0.5, y + 0.5, z + 0.5, 3), 300);
          continue;
        }
        world.set(x, y, z, BLOCK.AIR);
      }
    }
  }
  world.buildMeshes(scene);
  const d = Math.hypot(player.x - cx, player.y + 1 - cy, player.z - cz);
  if (d < r + 2) damage(Math.ceil((r + 2 - d) * 3));
  sfx.explosion();
}

function igniteTNT(hit) {
  world.set(hit.x, hit.y, hit.z, BLOCK.AIR);
  world.buildMeshes(scene);
  sfx.fuse();
  setTimeout(() => explode(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5, 3), 1500);
}

function trySleep() {
  if (lastNightF > 0.5) {
    state.time = Math.ceil(state.time / 600) * 600;
    state.health = MAX_HEALTH;
    renderHearts();
    toast('Amaneciste');
  } else {
    toast('Solo puedes dormir de noche');
  }
}

const highlight = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.002, 1.002, 1.002)),
  new THREE.LineBasicMaterial({ color: 0x111111 })
);
highlight.visible = false;
scene.add(highlight);

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

const keys = {};
window.addEventListener('keydown', e => { keys[e.code] = true; });
window.addEventListener('keyup', e => { keys[e.code] = false; });
window.addEventListener('mousedown', e => {
  if (!state.playing || state.dead) return;
  if (e.button === 0) tapAction();
  if (e.button === 2) startMining();
});
window.addEventListener('mouseup', e => { if (e.button === 2) stopMining(); });
window.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('mousemove', e => {
  if (!state.playing || document.pointerLockElement !== canvas) return;
  state.yaw -= e.movementX * 0.0025;
  state.pitch -= e.movementY * 0.0025;
  clampPitch();
});
canvas.addEventListener('click', () => {
  if (state.playing && !('ontouchstart' in window)) canvas.requestPointerLock();
});

function clampPitch() {
  state.pitch = Math.max(-1.5, Math.min(1.5, state.pitch));
}

function selectedId() {
  return state.hotbar[state.selected];
}

function addItem(id, n) {
  state.inventory[id] = (state.inventory[id] || 0) + n;
  if (!state.hotbar.includes(id) && state.hotbar.length < 9) state.hotbar.push(id);
  renderHotbar();
}

function takeItem(id, n) {
  state.inventory[id] = (state.inventory[id] || 0) - n;
  if (state.inventory[id] <= 0) {
    delete state.inventory[id];
    if (!TOOLS[id] && state.hotbar.includes(id)) {
      const i = state.hotbar.indexOf(id);
      state.hotbar.splice(i, 1);
      if (state.selected >= state.hotbar.length) state.selected = Math.max(0, state.hotbar.length - 1);
    }
  }
  renderHotbar();
}

function blockUnder() {
  const id = world.get(Math.floor(player.x), Math.floor(player.y - 0.15), Math.floor(player.z));
  return (BLOCKS[id] && BLOCKS[id].sound) || 'soft';
}

function collides(px, py, pz) {
  const r = 0.3;
  for (const dx of [-r, r]) {
    for (const dz of [-r, r]) {
      for (const dy of [0, 0.9, 1.7]) {
        if (world.solid(Math.floor(px + dx), Math.floor(py + dy), Math.floor(pz + dz))) return true;
      }
    }
  }
  return false;
}

function physics(dt) {
  let mx = 0;
  let mz = 0;
  if (keys.KeyW) mz -= 1;
  if (keys.KeyS) mz += 1;
  if (keys.KeyA) mx -= 1;
  if (keys.KeyD) mx += 1;
  mx += joy.x;
  mz += joy.y;
  const mag = Math.hypot(mx, mz);
  const len = Math.min(1, mag);
  if (mag > 0) { mx /= mag; mz /= mag; }
  const sin = Math.sin(state.yaw);
  const cos = Math.cos(state.yaw);
  const vx = (mx * cos - mz * sin) * WALK * len;
  const vz = (mz * cos + mx * sin) * WALK * len;

  if ((keys.Space || jumpHeld) && state.onGround) {
    state.vel.y = JUMP_V;
    state.onGround = false;
    sfx.jump();
  }
  state.vel.y = Math.max(TERMINAL, state.vel.y - GRAVITY * dt);
  if (!state.onGround) state.peakY = Math.max(state.peakY, player.y);

  let ny = player.y + state.vel.y * dt;
  if (collides(player.x, ny, player.z)) {
    if (state.vel.y < 0) {
      ny = Math.floor(ny) + 1;
      if (collides(player.x, ny, player.z)) ny = player.y;
      land();
      state.onGround = true;
    } else {
      ny = player.y;
    }
    state.vel.y = 0;
  } else {
    state.onGround = false;
  }
  player.y = ny;

  const speed = Math.hypot(vx, vz);
  if (speed > 0.5 && state.onGround) {
    state.stepTimer -= speed * dt;
    if (state.stepTimer <= 0) {
      state.stepTimer = 1.5;
      sfx.step(blockUnder());
    }
  }

  let nx = player.x + vx * dt;
  if (!collides(nx, player.y, player.z)) player.x = nx;
  let nz = player.z + vz * dt;
  if (!collides(player.x, player.y, nz)) player.z = nz;

  const drain = speed > 0.5 ? 1 : 0.25;
  state.hungerTimer += dt * drain;
  if (state.hungerTimer > 28) {
    state.hungerTimer = 0;
    if (state.hunger > 0) state.hunger--;
    renderHunger();
  }
  if (state.hunger >= 18 && state.health < MAX_HEALTH) {
    state.regenTimer += dt;
    if (state.regenTimer > 5) {
      state.regenTimer = 0;
      state.health = Math.min(MAX_HEALTH, state.health + 1);
      renderHearts();
    }
  }
  if (state.hunger <= 0) {
    state.starveTimer += dt;
    if (state.starveTimer > 4) {
      state.starveTimer = 0;
      damage(1);
    }
  }

  if (player.y < -14) respawn(false);
}

function land() {
  const fall = state.peakY - player.y;
  state.peakY = player.y;
  if (fall > 3.2) {
    const dmg = Math.floor(fall - 3);
    if (dmg > 0) damage(dmg);
  }
  sfx.step(blockUnder());
}

function damage(halfHearts) {
  if (state.dead) return;
  state.health = Math.max(0, state.health - halfHearts);
  sfx.hurt();
  renderHearts();
  const f = document.getElementById('hurt');
  f.style.opacity = '0.45';
  setTimeout(() => { f.style.opacity = '0'; }, 120);
  if (state.health <= 0) die();
}

function die() {
  state.dead = true;
  stopMining();
  document.getElementById('death').style.display = 'flex';
}

function respawn(hideDeath) {
  state.health = MAX_HEALTH;
  state.hunger = MAX_HUNGER;
  state.dead = false;
  if (hideDeath) document.getElementById('death').style.display = 'none';
  const top = world.columnTop(0, 0);
  player.x = 0.5;
  player.z = 0.5;
  player.y = top + 1.2;
  state.vel.set(0, 0, 0);
  state.peakY = player.y;
  renderHearts();
  renderHunger();
}

function cameraUpdate() {
  camera.position.set(player.x, player.y + 1.62, player.z);
  camera.rotation.order = 'YXZ';
  camera.rotation.y = state.yaw;
  camera.rotation.x = state.pitch;
}

const dirVec = new THREE.Vector3();
function eyeRay() {
  camera.getWorldDirection(dirVec);
  return world.raycast(camera.position, dirVec, 6);
}

function toolFor(info) {
  const id = selectedId();
  const tool = TOOLS[id];
  if (!tool) return { match: false, speed: 1, canDrop: !info.needsTool };
  if (tool.kind === info.tool) return { match: true, speed: tool.speed, canDrop: true };
  if (tool.kind === 'sword' && !info.needsTool) return { match: false, speed: 1.5, canDrop: !info.needsTool };
  return { match: false, speed: 1, canDrop: !info.needsTool };
}

function startMining() {
  state.mining = 'start';
}

function stopMining() {
  state.mining = null;
  state.mineT = 0;
  document.getElementById('break-bar').style.width = '0';
}

function finishBreak(hit) {
  const info = BLOCKS[hit.block];
  world.set(hit.x, hit.y, hit.z, BLOCK.AIR);
  world.buildMeshes(scene);
  state.broken++;
  sfx.breakBlock(info.sound);
  if (info.drop) addItem(info.drop, 1);
  updateCounters();
}

function miningUpdate(dt) {
  if (!state.mining || state.dead) {
    if (!state.mining) document.getElementById('break-bar').style.width = '0';
    return;
  }
  const hit = eyeRay();
  if (!hit || UNBREAKABLE.has(hit.block)) {
    state.mineT = 0;
    document.getElementById('break-bar').style.width = '0';
    return;
  }
  const key = hit.x + ',' + hit.y + ',' + hit.z;
  if (state.mining !== key) {
    state.mining = key;
    state.mineT = 0;
  }
  const info = BLOCKS[hit.block];
  const t = toolFor(info);
  const time = info.needsTool && !t.match ? info.hardness * 1.5 : info.hardness / t.speed;
  state.mineT += dt;
  const p = Math.min(1, state.mineT / time);
  document.getElementById('break-bar').style.width = (p * 60) + 'px';
  if (Math.random() < dt * 6) sfx.step(info.sound);
  if (p >= 1) {
    if (t.canDrop) {
      finishBreak(hit);
    } else {
      world.set(hit.x, hit.y, hit.z, BLOCK.AIR);
      world.buildMeshes(scene);
      sfx.breakBlock(info.sound);
    }
    stopMining();
  }
}

const dirV = new THREE.Vector3();
function tapAction() {
  camera.getWorldDirection(dirV);
  const mob = mobs.raycastMob(camera.position, dirV, 4);
  if (mob) {
    const id = selectedId();
    const dmg = TOOLS[id] ? TOOLS[id].damage : 1;
    mob.hurt(dmg, world);
    sfx.burst('wood', 0.5, 0.4);
    if (mob.kind === 'sheep') sfx.baa();
    if (mob.health <= 0 && mob.kind === 'pig') {
      addItem(117, 1 + (Math.random() < 0.5 ? 1 : 0));
    }
    if (mob.health <= 0 && mob.kind === 'sheep') {
      addItem(BLOCK.WOOL, 1 + (Math.random() < 0.5 ? 1 : 0));
    }
    return;
  }
  const hit = eyeRay();
  if (!hit) {
    if (selectedId() === ITEM.BED) trySleep();
    return;
  }
  if (hit.block === BLOCK.FURNACE) {
    openFurnace();
    return;
  }
  if (hit.block === BLOCK.TNT) {
    igniteTNT(hit);
    return;
  }
  placeBlock(hit);
}

function placeBlock(hit) {
  const id = selectedId();
  if (!id) return;
  if (FOOD[id]) {
    eat();
    return;
  }
  if (id >= 100) return;
  const bx = hit.x + hit.face[0];
  const by = hit.y + hit.face[1];
  const bz = hit.z + hit.face[2];
  const cur = world.get(bx, by, bz);
  if (cur !== BLOCK.AIR && cur !== BLOCK.WATER) return;
  if (world.intersectsPlayer(bx, by, bz, player)) return;
  if (!state.inventory[id]) return;
  takeItem(id, 1);
  world.set(bx, by, bz, id);
  world.buildMeshes(scene);
  state.placed++;
  sfx.placeBlock(BLOCKS[id].sound);
  updateCounters();
}

function eat() {
  const id = selectedId();
  const f = FOOD[id];
  if (!f || state.hunger >= MAX_HUNGER) return;
  state.hunger = Math.min(MAX_HUNGER, state.hunger + f.heal);
  takeItem(id, 1);
  sfx.burst('soft', 0.6, 0.7);
  renderHunger();
}

const joy = { x: 0, y: 0, id: null, ox: 0, oy: 0 };
const look = { id: null, lx: 0, ly: 0, sx: 0, sy: 0, moved: false, t0: 0, mining: false };
let jumpHeld = false;

function bindTouch(el, handlers) {
  el.addEventListener('touchstart', e => {
    e.preventDefault();
    for (const t of e.changedTouches) handlers.start(t);
  }, { passive: false });
  el.addEventListener('touchmove', e => {
    e.preventDefault();
    for (const t of e.changedTouches) handlers.move(t);
  }, { passive: false });
  el.addEventListener('touchend', e => {
    e.preventDefault();
    for (const t of e.changedTouches) handlers.end(t);
  }, { passive: false });
  el.addEventListener('touchcancel', e => {
    for (const t of e.changedTouches) handlers.end(t);
  });
}

bindTouch(document.getElementById('joy-zone'), {
  start(t) {
    if (joy.id !== null) return;
    joy.id = t.identifier;
    joy.ox = t.clientX;
    joy.oy = t.clientY;
    const n = document.getElementById('joy-knob');
    n.parentElement.style.display = 'block';
    n.parentElement.style.left = (t.clientX - 60) + 'px';
    n.parentElement.style.top = (t.clientY - 60) + 'px';
  },
  move(t) {
    if (t.identifier !== joy.id) return;
    const dx = t.clientX - joy.ox;
    const dy = t.clientY - joy.oy;
    const max = 55;
    const d = Math.min(max, Math.hypot(dx, dy));
    const ang = Math.atan2(dy, dx);
    joy.x = Math.cos(ang) * d / max;
    joy.y = Math.sin(ang) * d / max;
    const n = document.getElementById('joy-knob');
    n.style.transform = 'translate(' + (Math.cos(ang) * d) + 'px,' + (Math.sin(ang) * d) + 'px)';
  },
  end(t) {
    if (t.identifier !== joy.id) return;
    joy.id = null;
    joy.x = 0;
    joy.y = 0;
    document.getElementById('joy-base').style.display = 'none';
    const n = document.getElementById('joy-knob');
    n.style.transform = 'translate(0,0)';
  }
});

bindTouch(document.getElementById('look-zone'), {
  start(t) {
    if (look.id !== null) return;
    look.id = t.identifier;
    look.lx = t.clientX;
    look.ly = t.clientY;
    look.sx = t.clientX;
    look.sy = t.clientY;
    look.moved = false;
    look.t0 = performance.now();
    look.mining = false;
  },
  move(t) {
    if (t.identifier !== look.id) return;
    const dx = t.clientX - look.lx;
    const dy = t.clientY - look.ly;
    look.lx = t.clientX;
    look.ly = t.clientY;
    if (Math.hypot(t.clientX - look.sx, t.clientY - look.sy) > 14) look.moved = true;
    state.yaw -= dx * 0.005;
    state.pitch -= dy * 0.005;
    clampPitch();
  },
  end(t) {
    if (t.identifier !== look.id) return;
    const held = performance.now() - look.t0;
    const quick = held < 300 && !look.moved;
    if (look.mining) {
      stopMining();
    } else if (quick) {
      tapAction();
    }
    look.id = null;
  }
});

setInterval(() => {
  if (!state.playing || state.dead) return;
  if (look.id !== null && !look.moved && performance.now() - look.t0 >= 350) {
    if (!look.mining) {
      look.mining = true;
      startMining();
    }
  }
}, 60);

const jumpBtn = document.getElementById('btn-jump');
jumpBtn.addEventListener('touchstart', e => { e.preventDefault(); jumpHeld = true; }, { passive: false });
jumpBtn.addEventListener('touchend', e => { e.preventDefault(); jumpHeld = false; }, { passive: false });

function renderHotbar() {
  const bar = document.getElementById('hotbar');
  bar.innerHTML = '';
  state.hotbar.forEach((id, i) => {
    const slot = document.createElement('div');
    slot.className = 'slot' + (i === state.selected ? ' sel' : '');
    const icon = iconOf(id);
    const cnt = state.inventory[id] || 0;
    const inner = icon
      ? '<div class="emoji">' + icon + '</div>'
      : '<div class="cube" style="background:#' + colorOf(id).toString(16).padStart(6, '0') + '"></div>';
    slot.innerHTML = inner + (TOOLS[id] ? '' : '<span class="cnt">' + cnt + '</span>') + '<span class="lbl">' + nameOf(id) + '</span>';
    slot.addEventListener('click', () => {
      state.selected = i;
      renderHotbar();
    });
    bar.appendChild(slot);
  });
}

function renderHearts() {
  const el = document.getElementById('hearts');
  let html = '';
  for (let i = 0; i < 10; i++) {
    const v = state.health - i * 2;
    html += '<span class="heart ' + (v >= 2 ? 'full' : v === 1 ? 'half' : 'empty') + '">\u2665</span>';
  }
  el.innerHTML = html;
}

function renderHunger() {
  const el = document.getElementById('hunger');
  let html = '';
  for (let i = 0; i < 10; i++) {
    const v = state.hunger - i * 2;
    html += '<span class="heart ' + (v >= 2 ? 'full' : v === 1 ? 'half' : 'empty') + '">\ud83c\udf57</span>';
  }
  el.innerHTML = html;
}

function updateCounters() {
  document.getElementById('stat-broken').textContent = state.broken;
  document.getElementById('stat-placed').textContent = state.placed;
}

function renderCraft() {
  const list = document.getElementById('craft-list');
  list.innerHTML = '';
  for (const r of RECIPES) {
    const ok = canCraft(state.inventory, r);
    const row = document.createElement('div');
    row.className = 'recipe' + (ok ? '' : ' off');
    const req = r.need.map(([id, n]) => n + '× ' + nameOf(id)).join(' + ');
    row.innerHTML = '<span class="r-name">' + (iconOf(r.out) || '🧱') + ' ' + r.label + (r.qty > 1 ? ' ×' + r.qty : '') + '</span><span class="r-req">' + req + '</span>';
    const btn = document.createElement('button');
    btn.textContent = 'Crear';
    btn.disabled = !ok;
    btn.addEventListener('click', () => {
      if (doCraft(state.inventory, r)) {
        sfx.burst('wood', 0.7, 0.6);
        renderHotbar();
        renderCraft();
      }
    });
    row.appendChild(btn);
    list.appendChild(row);
  }
}

function renderFurnace() {
  const list = document.getElementById('furnace-list');
  list.innerHTML = '';
  for (const s of SMELTING) {
    const ok = canSmelt(state.inventory, s);
    const row = document.createElement('div');
    row.className = 'recipe' + (ok ? '' : ' off');
    row.innerHTML = '<span class="r-name">' + (iconOf(s.out) || '🧱') + ' ' + s.label + '</span><span class="r-req">' + s.need[1] + '× ' + nameOf(s.need[0]) + ' + ' + s.fuel[1] + '× ' + nameOf(s.fuel[0]) + '</span>';
    const btn = document.createElement('button');
    btn.textContent = 'Fundir';
    btn.disabled = !ok;
    btn.addEventListener('click', () => {
      if (doSmelt(state.inventory, s)) {
        sfx.burst('stone', 0.7, 0.8);
        renderHotbar();
        renderFurnace();
      }
    });
    row.appendChild(btn);
    list.appendChild(row);
  }
}

function openCraft() {
  renderCraft();
  document.getElementById('craft-panel').style.display = 'flex';
}

function openFurnace() {
  renderFurnace();
  document.getElementById('furnace-panel').style.display = 'flex';
}

document.getElementById('btn-craft').addEventListener('click', openCraft);
document.getElementById('craft-close').addEventListener('click', () => {
  document.getElementById('craft-panel').style.display = 'none';
});
document.getElementById('furnace-close').addEventListener('click', () => {
  document.getElementById('furnace-panel').style.display = 'none';
});

function clockText(sec) {
  const total = ((sec % 600) + 600) % 600;
  const h = Math.floor(total / 25 + 6) % 24;
  const m = Math.floor((total % 25) / 25 * 60);
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
}

let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (state.playing) {
    if (!state.dead) physics(dt);
    miningUpdate(dt);
    cameraUpdate();
    const hit = state.dead ? null : eyeRay();
    if (hit) {
      highlight.visible = true;
      highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
    } else {
      highlight.visible = false;
    }
    const nightF = sky.update(scene, camera.position, state.time, blockMaterials);
    lastNightF = nightF;
    if (!state.dead) {
      state.time += dt;
      mobs.update(dt, player, nightF > 0.5, dmg => damage(dmg));
      document.getElementById('timer').textContent = clockText(state.time);
    } else {
      mobs.update(dt, player, nightF > 0.5, () => {});
    }
  }
  renderer.render(scene, camera);
}
requestAnimationFrame(loop);

document.getElementById('btn-play').addEventListener('click', () => {
  sfx.init();
  trackIdx = 0;
  music.src = TRACKS[0];
  music.play().catch(() => {});
  document.getElementById('start').style.display = 'none';
  document.getElementById('hud').style.display = 'block';
  state.playing = true;
  respawn(false);
  mobs.spawnInitialPigs();
});

document.getElementById('btn-respawn').addEventListener('click', () => {
  respawn(true);
});

function backToMenu() {
  document.getElementById('death').style.display = 'none';
  document.getElementById('hud').style.display = 'none';
  document.getElementById('start').style.display = 'flex';
  state.playing = false;
  state.dead = false;
  state.time = 150;
  state.broken = 0;
  state.placed = 0;
  state.health = MAX_HEALTH;
  state.hunger = MAX_HUNGER;
  state.inventory = {};
  state.hotbar = [BLOCK.DIRT, BLOCK.STONE, BLOCK.WOOD, BLOCK.PLANKS];
  state.inventory[BLOCK.DIRT] = 16;
  state.inventory[BLOCK.PLANKS] = 8;
  state.selected = 0;
  for (const m of [...mobs.list]) mobs.remove(m);
  music.pause();
  renderHotbar();
  renderHearts();
  renderHunger();
  updateCounters();
}

document.getElementById('btn-menu-death').addEventListener('click', backToMenu);

renderHotbar();
renderHearts();
renderHunger();
updateCounters();
cameraUpdate();
sky.update(scene, camera.position, state.time, blockMaterials);

window.addEventListener('error', e => {
  const f = document.getElementById('fatal');
  if (f) {
    f.style.display = 'block';
    f.textContent = 'Error: ' + (e.message || 'desconocido');
  }
});
