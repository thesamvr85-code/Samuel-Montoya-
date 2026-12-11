import * as THREE from 'three';
import { B, BLOCKS } from './blocks.js';
import { WATER_LEVEL, CHUNK, WORLD_HEIGHT } from './world.js';

const RENDER_CHUNKS = 3;
const BUILDS_PER_FRAME = 2;

function makeTexture(kind) {
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);
  let seed = kind.length * 7919 + size;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return (seed % 1000) / 1000;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let v = 255;
      if (kind === 'speckle') v = 255 - rand() * 26;
      else if (kind === 'blotch') v = 235 - rand() * 42;
      else if (kind === 'grainV') v = 238 - (x % 4 === 0 ? 26 : 0) - rand() * 14;
      else if (kind === 'grainH') v = 238 - (y % 4 === 0 ? 26 : 0) - rand() * 14;
      else if (kind === 'stripes') v = (y % 8 < 3) ? 214 - rand() * 14 : 250 - rand() * 10;
      else if (kind === 'grid') v = (x % 8 < 1 || y % 8 < 1) ? 215 : 250 - rand() * 10;
      else if (kind === 'plain') v = 252 - rand() * 6;
      ctx.fillStyle = `rgb(${v | 0},${v | 0},${v | 0})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fillRect(0, 0, size, 1);
  ctx.fillRect(0, 0, 1, size);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(0, size - 1, size, 1);
  ctx.fillRect(size - 1, 0, 1, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

const TEXTURE_KINDS = {
  [B.GRASS]: 'speckle',
  [B.TIERRA]: 'blotch',
  [B.PIEDRA]: 'blotch',
  [B.NIEVE]: 'plain',
  [B.ARENA]: 'speckle',
  [B.MADERA]: 'grainV',
  [B.HOJA]: 'speckle',
  [B.MINERAL]: 'blotch',
  [B.VIDRIO]: 'plain',
  [B.SILICIO]: 'grainH',
  [B.COBRE]: 'grainH',
  [B.ANTORCHA]: 'speckle',
  [B.TNT]: 'stripes',
  [B.MOTOR]: 'blotch',
  [B.PANTALLA]: 'plain',
  [B.REPETIDOR]: 'grainV',
  [B.CHIP]: 'grid'
};

export class ChunkManager {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.chunks = new Map();
    this.queue = [];
    this.pending = new Set();
    this.geo = new THREE.BoxGeometry(1, 1, 1);
    this.mats = new Map();
    this.motors = new Map();
    this.renderChunks = RENDER_CHUNKS;
    for (const idStr of Object.keys(BLOCKS)) {
      const id = Number(idStr);
      const def = BLOCKS[id];
      const tex = makeTexture(TEXTURE_KINDS[id] || 'speckle');
      let mat;
      if (def.component === 'torch') {
        mat = new THREE.MeshBasicMaterial({ color: 0xffffff, map: tex });
      } else {
        mat = new THREE.MeshLambertMaterial({
          color: 0xffffff,
          map: tex,
          flatShading: true,
          transparent: !!def.transparent,
          opacity: def.transparent ? 0.55 : 1
        });
      }
      this.mats.set(id, mat);
    }
    const waterGeo = new THREE.PlaneGeometry(140, 140);
    const waterMat = new THREE.MeshLambertMaterial({
      color: 0x3f8fe8,
      transparent: true,
      opacity: 0.58,
      flatShading: true
    });
    this.water = new THREE.Mesh(waterGeo, waterMat);
    this.water.rotation.x = -Math.PI / 2;
    this.water.position.set(49.5, WATER_LEVEL + 0.65, 49.5);
    scene.add(this.water);
  }

  matFor(id) {
    return this.mats.get(id);
  }

  chunkKey(cx, cz) {
    return cx + ',' + cz;
  }

  update(px, pz) {
    const pcx = Math.floor(px / CHUNK);
    const pcz = Math.floor(pz / CHUNK);
    const R = this.renderChunks;
    const needed = new Set();
    for (let dx = -R; dx <= R; dx++) {
      for (let dz = -R; dz <= R; dz++) {
        needed.add(this.chunkKey(pcx + dx, pcz + dz));
      }
    }
    for (const [ck, entry] of this.chunks) {
      if (!needed.has(ck)) {
        this.disposeChunk(entry);
        this.chunks.delete(ck);
      }
    }
    this.queue = [];
    for (const ck of needed) {
      if (!this.chunks.has(ck)) this.queue.push(ck);
    }
    this.queue.sort((a, b) => {
      const [ax, az] = a.split(',').map(Number);
      const [bx, bz] = b.split(',').map(Number);
      return (Math.abs(ax - pcx) + Math.abs(az - pcz)) - (Math.abs(bx - pcx) + Math.abs(bz - pcz));
    });
    let built = 0;
    while (this.queue.length && built < BUILDS_PER_FRAME) {
      this.buildChunk(this.queue.shift());
      built++;
    }
    this.flushPending();
  }

  markDirty(x, z) {
    const cx = Math.floor(x / CHUNK);
    const cz = Math.floor(z / CHUNK);
    const lx = ((x % CHUNK) + CHUNK) % CHUNK;
    const lz = ((z % CHUNK) + CHUNK) % CHUNK;
    this.pending.add(cx + ',' + cz);
    if (lx === 0) this.pending.add((cx - 1) + ',' + cz);
    if (lx === CHUNK - 1) this.pending.add((cx + 1) + ',' + cz);
    if (lz === 0) this.pending.add(cx + ',' + (cz - 1));
    if (lz === CHUNK - 1) this.pending.add(cx + ',' + (cz + 1));
  }

  flushPending() {
    if (!this.pending.size) return;
    for (const ck of this.pending) {
      if (!this.chunks.has(ck)) continue;
      const [cx, cz] = ck.split(',').map(Number);
      this.buildChunkNow(cx, cz);
    }
    this.pending.clear();
  }

  buildChunkNow(cx, cz) {
    const ck = this.chunkKey(cx, cz);
    if (!this.world.chunks.has(ck) && !this.chunks.has(ck)) return;
    const existing = this.chunks.get(ck);
    if (existing) {
      this.disposeChunk(existing);
      this.chunks.delete(ck);
    }
    this.queue = this.queue.filter(k => k !== ck);
    this.buildChunk(ck);
  }

  buildChunk(ck) {
    const [cx, cz] = ck.split(',').map(Number);
    const store = this.world.chunks.get(ck);
    const byType = new Map();
    if (store) {
      for (const [idx, id] of store) {
        const y = Math.floor(idx / (CHUNK * CHUNK));
        const rem = idx % (CHUNK * CHUNK);
        const lz = Math.floor(rem / CHUNK);
        const lx = rem % CHUNK;
        const wx = cx * CHUNK + lx;
        const wy = y;
        const wz = cz * CHUNK + lz;
        if (this.isBuried(wx, wy, wz)) continue;
        if (!byType.has(id)) byType.set(id, []);
        byType.get(id).push([wx, wy, wz]);
      }
    }
    const entry = { byType: new Map(), index: new Map() };
    for (const [id, positions] of byType) {
      const def = BLOCKS[id];
      const mesh = new THREE.InstancedMesh(this.geo, this.matFor(id), positions.length);
      mesh.frustumCulled = true;
      const m = new THREE.Matrix4();
      const color = new THREE.Color(def.color);
      positions.forEach(([wx, wy, wz], i) => {
        const sc = def.scale || [1, 1, 1];
        m.makeScale(sc[0], sc[1], sc[2]);
        m.setPosition(wx + 0.5, wy + (sc[1] < 1 ? sc[1] / 2 : 0.5), wz + 0.5);
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, color);
        entry.index.set(wx + ',' + wy + ',' + wz, { mesh, i });
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this.group.add(mesh);
      entry.byType.set(id, mesh);
    }
    this.chunks.set(ck, entry);
  }

  isBuried(x, y, z) {
    return this.opaque(x + 1, y, z) && this.opaque(x - 1, y, z) &&
      this.opaque(x, y + 1, z) && this.opaque(x, y - 1, z) &&
      this.opaque(x, y, z + 1) && this.opaque(x, y, z - 1);
  }

  opaque(x, y, z) {
    if (y < 0) return true;
    const id = this.world.get(x, y, z);
    if (id === B.AIR) return false;
    const def = BLOCKS[id];
    return def.solid && !def.transparent;
  }

  paint(k, colorHex) {
    for (const entry of this.chunks.values()) {
      const rec = entry.index.get(k);
      if (rec) {
        rec.mesh.setColorAt(rec.i, new THREE.Color(colorHex));
        rec.mesh.instanceColor.needsUpdate = true;
        return;
      }
    }
  }

  addMotor(x, y, z, powered) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(this.geo, new THREE.MeshLambertMaterial({ color: 0x4F4F4F, flatShading: true }));
    base.scale.set(0.95, 0.4, 0.95);
    base.position.set(0, -0.3, 0);
    const rotor = new THREE.Mesh(this.geo, new THREE.MeshLambertMaterial({ color: 0xB87333, flatShading: true }));
    rotor.scale.set(0.5, 0.7, 0.2);
    rotor.position.y = 0.25;
    g.add(base, rotor);
    g.position.set(x + 0.5, y + 0.5, z + 0.5);
    g.userData.rotor = rotor;
    g.userData.angle = 0;
    g.userData.powered = !!powered;
    this.scene.add(g);
    this.motors.set(x + ',' + y + ',' + z, g);
  }

  removeMotor(x, y, z) {
    const k = x + ',' + y + ',' + z;
    const g = this.motors.get(k);
    if (g) {
      this.scene.remove(g);
      this.motors.delete(k);
    }
  }

  setMotorPowered(x, y, z, powered) {
    const g = this.motors.get(x + ',' + y + ',' + z);
    if (g) g.userData.powered = !!powered;
  }

  spinMotors(dt) {
    for (const g of this.motors.values()) {
      if (g.userData.powered) {
        g.userData.angle += dt * 6;
        g.userData.rotor.rotation.y = g.userData.angle;
        g.userData.rotor.position.x = Math.sin(g.userData.angle * 2) * 0.15;
      }
    }
  }

  syncMotors() {
    for (const [k, id] of this.world.components) {
      if (id === B.MOTOR && !this.motors.has(k)) {
        const [x, y, z] = k.split(',').map(Number);
        this.addMotor(x, y, z, false);
      }
    }
    for (const k of [...this.motors.keys()]) {
      if (this.world.components.get(k) !== B.MOTOR) {
        const [x, y, z] = k.split(',').map(Number);
        this.removeMotor(x, y, z);
      }
    }
  }

  disposeChunk(entry) {
    for (const mesh of entry.byType.values()) {
      this.group.remove(mesh);
      mesh.dispose();
    }
  }
}
