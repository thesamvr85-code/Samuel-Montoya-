import * as THREE from 'three';
import { BLOCK, BLOCKS, HOTBAR } from './blocks.js';
import { World } from './world.js';

const STAGE_SECONDS = 60;

const state = {
  playing: false,
  finished: false,
  time: 0,
  broken: 0,
  placed: 0,
  selected: 0,
  inventory: {},
  yaw: 0,
  pitch: 0,
  onGround: false,
  vel: new THREE.Vector3()
};

HOTBAR.forEach(b => { state.inventory[b] = b === BLOCK.DIRT ? 16 : 8; });

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.Fog(0x87ceeb, 18, 42);
const camera = new THREE.PerspectiveCamera(75, 1, 0.1, 60);

const player = { x: 0.5, y: 8, z: 0.5 };
const world = new World();
world.buildMeshes(scene);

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
  if (!state.playing) return;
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
  const speed = 4.2;
  let mx = 0;
  let mz = 0;
  if (keys.KeyW) mz -= 1;
  if (keys.KeyS) mz += 1;
  if (keys.KeyA) mx -= 1;
  if (keys.KeyD) mx += 1;
  mx += joy.x;
  mz += joy.y;
  const len = Math.hypot(mx, mz);
  if (len > 1) { mx /= len; mz /= len; }
  const sin = Math.sin(state.yaw);
  const cos = Math.cos(state.yaw);
  const vx = (mx * cos - mz * sin) * speed;
  const vz = (mz * cos + mx * sin) * speed;
  if ((keys.Space || jumpHeld) && state.onGround) state.vel.y = 7.5;
  state.vel.y = Math.max(-18, state.vel.y - 22 * dt);
  let ny = player.y + state.vel.y * dt;
  if (collides(player.x, ny, player.z)) {
    if (state.vel.y < 0) {
      ny = Math.floor(ny) + 1;
      if (collides(player.x, ny, player.z)) ny = player.y;
      state.onGround = true;
    } else {
      ny = player.y;
    }
    state.vel.y = 0;
  } else {
    state.onGround = false;
  }
  player.y = ny;
  let nx = player.x + vx * dt;
  if (!collides(nx, player.y, player.z)) player.x = nx;
  let nz = player.z + vz * dt;
  if (!collides(player.x, player.y, nz)) player.z = nz;
  if (player.y < -12) {
    player.x = 0.5;
    player.z = 0.5;
    player.y = 10;
    state.vel.set(0, 0, 0);
  }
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
  const id = hit.block;
  world.set(hit.x, hit.y, hit.z, BLOCK.AIR);
  world.buildMeshes(scene);
  state.broken++;
  state.inventory[id] = (state.inventory[id] || 0) + 1;
  if (!HOTBAR.includes(id) && HOTBAR.length < 6) HOTBAR.push(id);
  renderHotbar();
  updateCounters();
}

function tryPlace() {
  const hit = eyeRay();
  if (!hit) return;
  const bx = hit.x + hit.face[0];
  const by = hit.y + hit.face[1];
  const bz = hit.z + hit.face[2];
  if (world.get(bx, by, bz) !== BLOCK.AIR && world.get(bx, by, bz) !== BLOCK.WATER) return;
  if (world.intersectsPlayer(bx, by, bz, player)) return;
  const id = HOTBAR[state.selected];
  if (!state.inventory[id]) return;
  state.inventory[id]--;
  world.set(bx, by, bz, id);
  world.buildMeshes(scene);
  state.placed++;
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

function updateCounters() {
  document.getElementById('stat-broken').textContent = state.broken;
  document.getElementById('stat-placed').textContent = state.placed;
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
    physics(dt);
    cameraUpdate();
    const hit = eyeRay();
    if (hit) {
      highlight.visible = true;
      highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
    } else {
      highlight.visible = false;
    }
    state.time += dt;
    document.getElementById('timer').textContent = fmt(state.time);
    if (state.time >= STAGE_SECONDS && !state.finished) {
      state.finished = true;
      document.getElementById('win-stats').textContent =
        'Bloques rotos: ' + state.broken + ' · Bloques colocados: ' + state.placed;
      document.getElementById('win').style.display = 'flex';
    }
  }
  renderer.render(scene, camera);
}
requestAnimationFrame(loop);

function spawn() {
  const top = world.columnTop(0, 0);
  player.x = 0.5;
  player.z = 0.5;
  player.y = top + 1.2;
  state.vel.set(0, 0, 0);
  state.yaw = Math.PI * 0.25;
  state.pitch = -0.15;
}

document.getElementById('btn-play').addEventListener('click', () => {
  document.getElementById('start').style.display = 'none';
  document.getElementById('hud').style.display = 'block';
  state.playing = true;
  spawn();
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
  state.time = 0;
  state.broken = 0;
  state.placed = 0;
  HOTBAR.forEach(b => { state.inventory[b] = b === BLOCK.DIRT ? 16 : 8; });
  renderHotbar();
  updateCounters();
});

renderHotbar();
updateCounters();
cameraUpdate();

window.addEventListener('error', e => {
  const f = document.getElementById('fatal');
  if (f) {
    f.style.display = 'block';
    f.textContent = 'Error: ' + (e.message || 'desconocido');
  }
});
