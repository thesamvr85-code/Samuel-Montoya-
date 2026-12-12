import * as THREE from 'three';
import { BLOCK, BLOCKS, HOTBAR, UNBREAKABLE } from './blocks.js';
import { World } from './world.js';
import { Sky } from './sky.js';
import { Audio } from './audio.js';

const STAGE_SECONDS = 600;
const WALK = 4.317;
const GRAVITY = 32;
const JUMP_V = 9.0;
const TERMINAL = -40;
const MAX_HEALTH = 20;

const state = {
  playing: false,
  finished: false,
  dead: false,
  time: 0,
  broken: 0,
  placed: 0,
  selected: 0,
  inventory: {},
  yaw: 0,
  pitch: 0,
  onGround: false,
  peakY: 0,
  stepTimer: 0,
  health: MAX_HEALTH,
  vel: new THREE.Vector3()
};

HOTBAR.forEach(b => { state.inventory[b] = 10; });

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
  if (e.button === 0) tryBreak();
  if (e.button === 2) tryPlace();
});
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
  if (mag > 0) {
    mx /= mag;
    mz /= mag;
  }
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
  document.getElementById('death').style.display = 'flex';
}

function respawn(hideDeath) {
  state.health = MAX_HEALTH;
  state.dead = false;
  if (hideDeath) document.getElementById('death').style.display = 'none';
  const top = world.columnTop(0, 0);
  player.x = 0.5;
  player.z = 0.5;
  player.y = top + 1.2;
  state.vel.set(0, 0, 0);
  state.peakY = player.y;
  renderHearts();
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

function tryBreak() {
  const hit = eyeRay();
  if (!hit) return;
  if (UNBREAKABLE.has(hit.block)) {
    sfx.burst('stone', 0.3, 0.4);
    return;
  }
  const id = hit.block;
  world.set(hit.x, hit.y, hit.z, BLOCK.AIR);
  world.buildMeshes(scene);
  state.broken++;
  state.inventory[id] = (state.inventory[id] || 0) + 1;
  if (!HOTBAR.includes(id) && HOTBAR.length < 6) HOTBAR.push(id);
  sfx.breakBlock(BLOCKS[id].sound);
  renderHotbar();
  updateCounters();
}

function tryPlace() {
  const hit = eyeRay();
  if (!hit) return;
  const bx = hit.x + hit.face[0];
  const by = hit.y + hit.face[1];
  const bz = hit.z + hit.face[2];
  const cur = world.get(bx, by, bz);
  if (cur !== BLOCK.AIR && cur !== BLOCK.WATER) return;
  if (world.intersectsPlayer(bx, by, bz, player)) return;
  const id = HOTBAR[state.selected];
  if (!state.inventory[id]) return;
  state.inventory[id]--;
  world.set(bx, by, bz, id);
  world.buildMeshes(scene);
  state.placed++;
  sfx.placeBlock(BLOCKS[id].sound);
  renderHotbar();
  updateCounters();
}

const joy = { x: 0, y: 0, id: null, ox: 0, oy: 0 };
const look = { id: null, lx: 0, ly: 0, sx: 0, sy: 0, moved: false, t0: 0, timer: null };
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
    look.timer = setTimeout(() => {
      if (!look.moved && look.id !== null) {
        tryBreak();
        look.timer = null;
        look.id = null;
      }
    }, 450);
  },
  move(t) {
    if (t.identifier !== look.id) return;
    const dx = t.clientX - look.lx;
    const dy = t.clientY - look.ly;
    look.lx = t.clientX;
    look.ly = t.clientY;
    if (Math.hypot(t.clientX - look.sx, t.clientY - look.sy) > 12) {
      look.moved = true;
      if (look.timer) { clearTimeout(look.timer); look.timer = null; }
    }
    state.yaw -= dx * 0.005;
    state.pitch -= dy * 0.005;
    clampPitch();
  },
  end(t) {
    if (t.identifier !== look.id) return;
    const quick = performance.now() - look.t0 < 300;
    if (!look.moved && quick) tryPlace();
    if (look.timer) { clearTimeout(look.timer); look.timer = null; }
    look.id = null;
  }
});

const jumpBtn = document.getElementById('btn-jump');
jumpBtn.addEventListener('touchstart', e => { e.preventDefault(); jumpHeld = true; }, { passive: false });
jumpBtn.addEventListener('touchend', e => { e.preventDefault(); jumpHeld = false; }, { passive: false });

function renderHotbar() {
  const bar = document.getElementById('hotbar');
  bar.innerHTML = '';
  HOTBAR.forEach((id, i) => {
    const slot = document.createElement('div');
    slot.className = 'slot' + (i === state.selected ? ' sel' : '');
    const c = '#' + BLOCKS[id].color.toString(16).padStart(6, '0');
    slot.innerHTML = '<div class="cube" style="background:' + c + '"></div><span class="cnt">' + (state.inventory[id] || 0) + '</span><span class="lbl">' + BLOCKS[id].name + '</span>';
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

function updateCounters() {
  document.getElementById('stat-broken').textContent = state.broken;
  document.getElementById('stat-placed').textContent = state.placed;
}

function clockText(sec) {
  const total = ((sec + 150) % 600 + 600) % 600;
  const h = Math.floor(total / 25 + 6) % 24;
  const m = Math.floor((total % 25) / 25 * 60);
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
}

function fmt(s) {
  return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
}

let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (state.playing) {
    if (!state.dead) physics(dt);
    cameraUpdate();
    const hit = state.dead ? null : eyeRay();
    if (hit) {
      highlight.visible = true;
      highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
    } else {
      highlight.visible = false;
    }
    sky.update(scene, camera.position, state.time + 150, blockMaterials);
    if (!state.dead) {
      state.time += dt;
      document.getElementById('timer').textContent = clockText(state.time);
      const remain = STAGE_SECONDS - state.time;
      document.getElementById('goal').textContent = remain > 0
        ? 'Etapa 2: sobrevive ' + fmt(Math.max(0, remain)) + ' más'
        : 'Etapa 2 completada';
      if (state.time >= STAGE_SECONDS && !state.finished) {
        state.finished = true;
        sfx.win();
        document.getElementById('win-stats').textContent =
          'Rotos: ' + state.broken + ' · Colocados: ' + state.placed + ' · Vida: ' + (state.health / 2) + ' corazones';
        document.getElementById('win').style.display = 'flex';
      }
    }
  }
  renderer.render(scene, camera);
}
requestAnimationFrame(loop);

document.getElementById('btn-play').addEventListener('click', () => {
  sfx.init();
  document.getElementById('start').style.display = 'none';
  document.getElementById('hud').style.display = 'block';
  state.playing = true;
  respawn(true);
});

document.getElementById('btn-continue').addEventListener('click', () => {
  document.getElementById('win').style.display = 'none';
});

document.getElementById('btn-menu').addEventListener('click', () => {
  document.getElementById('win').style.display = 'none';
  document.getElementById('hud').style.display = 'none';
  document.getElementById('start').style.display = 'flex';
  state.playing = false;
  state.finished = false;
  state.dead = false;
  state.time = 0;
  state.broken = 0;
  state.placed = 0;
  state.health = MAX_HEALTH;
  HOTBAR.forEach(b => { state.inventory[b] = 10; });
  renderHotbar();
  renderHearts();
  updateCounters();
});

document.getElementById('btn-respawn').addEventListener('click', () => {
  respawn(true);
});

document.getElementById('btn-menu-death').addEventListener('click', () => {
  document.getElementById('death').style.display = 'none';
  document.getElementById('hud').style.display = 'none';
  document.getElementById('start').style.display = 'flex';
  state.playing = false;
  state.finished = false;
  state.dead = false;
  state.time = 0;
  state.broken = 0;
  state.placed = 0;
  state.health = MAX_HEALTH;
  HOTBAR.forEach(b => { state.inventory[b] = 10; });
  renderHotbar();
  renderHearts();
  updateCounters();
});

renderHotbar();
renderHearts();
updateCounters();
cameraUpdate();
sky.update(scene, camera.position, 150, blockMaterials);

window.addEventListener('error', e => {
  const f = document.getElementById('fatal');
  if (f) {
    f.style.display = 'block';
    f.textContent = 'Error: ' + (e.message || 'desconocido');
  }
});
