import * as THREE from 'three';
import { B, BLOCKS } from './blocks.js';
import { WATER_LEVEL, CHUNK, WORLD_HEIGHT } from './world.js';

const RENDER_CHUNKS = 3;
const BUILDS_PER_FRAME = 2;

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
    for (const idStr of Object.keys(BLOCKS)) {
      const id = Number(idStr);
      const def = BLOCKS[id];
      let mat;
      if (def.component === 'torch') {
        mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      } else {
        mat = new THREE.MeshLambertMaterial({
          color: 0xffffff,
          flatShading: true,
          transparent: !!def.transparent,
          opacity: def.transparent ? 0.5 : 1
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
    const needed = new Set();
    for (let dx = -RENDER_CHUNKS; dx <= RENDER_CHUNKS; dx++) {
      for (let dz = -RENDER_CHUNKS; dz <= RENDER_CHUNKS; dz++) {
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
