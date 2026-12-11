import { B, BLOCKS } from './blocks.js';
import { fbm, hashRand } from './noise.js';

export const ISLAND_SIZE = 100;
export const ISLAND_HALF = ISLAND_SIZE / 2;
export const WORLD_HEIGHT = 128;
export const BUILD_MIN = -78;
export const BUILD_MAX = 177;
export const WATER_LEVEL = 3;
export const CHUNK = 16;

const key = (x, y, z) => x + ',' + y + ',' + z;

export class World {
  constructor() {
    this.chunks = new Map();
    this.torches = new Set();
    this.repeaters = new Map();
    this.switches = new Map();
    this.components = new Map();
    this.listeners = new Set();
  }

  chunkKeyOf(cx, cz) {
    return cx + ',' + cz;
  }

  chunkOf(x, z) {
    return this.chunks.get(this.chunkKeyOf(Math.floor(x / CHUNK), Math.floor(z / CHUNK)));
  }

  get(x, y, z) {
    if (y < 0 || y >= WORLD_HEIGHT) return B.AIR;
    const c = this.chunkOf(x, z);
    if (!c) return B.AIR;
    const idx = ((y * CHUNK + (((z % CHUNK) + CHUNK) % CHUNK)) * CHUNK) + (((x % CHUNK) + CHUNK) % CHUNK);
    return c.get(idx) || B.AIR;
  }

  set(x, y, z, id) {
    if (y < 0 || y >= WORLD_HEIGHT) return false;
    if (x < BUILD_MIN || x > BUILD_MAX || z < BUILD_MIN || z > BUILD_MAX) return false;
    const cx = Math.floor(x / CHUNK);
    const cz = Math.floor(z / CHUNK);
    let c = this.chunks.get(this.chunkKeyOf(cx, cz));
    if (!c) {
      c = new Map();
      this.chunks.set(this.chunkKeyOf(cx, cz), c);
    }
    const lx = ((x % CHUNK) + CHUNK) % CHUNK;
    const lz = ((z % CHUNK) + CHUNK) % CHUNK;
    const idx = (y * CHUNK + lz) * CHUNK + lx;
    const prev = c.get(idx) || B.AIR;
    if (prev === id) return false;
    if (prev !== B.AIR) this.unregister(prev, x, y, z);
    if (id === B.AIR) {
      c.delete(idx);
    } else {
      c.set(idx, id);
      this.register(id, x, y, z);
    }
    for (const fn of this.listeners) fn(x, y, z, prev, id);
    return true;
  }

  register(id, x, y, z) {
    const def = BLOCKS[id];
    if (!def || !def.component) return;
    const k = key(x, y, z);
    this.components.set(k, id);
    if (def.component === 'torch') this.torches.add(k);
    if (def.component === 'repeater') this.repeaters.set(k, { in: false, out: false });
    if (def.component === 'switch') this.switches.set(k, false);
  }

  unregister(id, x, y, z) {
    const def = BLOCKS[id];
    if (!def || !def.component) return;
    const k = key(x, y, z);
    this.components.delete(k);
    if (def.component === 'torch') this.torches.delete(k);
    if (def.component === 'repeater') this.repeaters.delete(k);
    if (def.component === 'switch') this.switches.delete(k);
  }

  isSolid(x, y, z) {
    const id = this.get(Math.floor(x), Math.floor(y), Math.floor(z));
    if (id === B.AIR) return false;
    return BLOCKS[id].solid;
  }

  inBuildBounds(x, z) {
    return x >= BUILD_MIN && x <= BUILD_MAX && z >= BUILD_MIN && z <= BUILD_MAX;
  }

  raycast(origin, dir, maxDist) {
    let x = Math.floor(origin.x);
    let y = Math.floor(origin.y);
    let z = Math.floor(origin.z);
    const stepX = dir.x > 0 ? 1 : -1;
    const stepY = dir.y > 0 ? 1 : -1;
    const stepZ = dir.z > 0 ? 1 : -1;
    const tDeltaX = Math.abs(1 / (dir.x || 1e-9));
    const tDeltaY = Math.abs(1 / (dir.y || 1e-9));
    const tDeltaZ = Math.abs(1 / (dir.z || 1e-9));
    let tMaxX = tDeltaX * (dir.x > 0 ? (x + 1 - origin.x) : (origin.x - x));
    let tMaxY = tDeltaY * (dir.y > 0 ? (y + 1 - origin.y) : (origin.y - y));
    let tMaxZ = tDeltaZ * (dir.z > 0 ? (z + 1 - origin.z) : (origin.z - z));
    let nx = 0, ny = 0, nz = 0;
    let t = 0;
    while (t <= maxDist) {
      const id = this.get(x, y, z);
      if (id !== B.AIR) {
        return { x, y, z, nx, ny, nz, id };
      }
      if (tMaxX < tMaxY && tMaxX < tMaxZ) {
        x += stepX; t = tMaxX; tMaxX += tDeltaX; nx = -stepX; ny = 0; nz = 0;
      } else if (tMaxY < tMaxZ) {
        y += stepY; t = tMaxY; tMaxY += tDeltaY; nx = 0; ny = -stepY; nz = 0;
      } else {
        z += stepZ; t = tMaxZ; tMaxZ += tDeltaZ; nx = 0; ny = 0; nz = -stepZ;
      }
    }
    return null;
  }

  generate() {
    for (let x = 0; x < ISLAND_SIZE; x++) {
      for (let z = 0; z < ISLAND_SIZE; z++) {
        const dx = (x - ISLAND_HALF + 0.5) / ISLAND_HALF;
        const dz = (z - ISLAND_HALF + 0.5) / ISLAND_HALF;
        const d = Math.sqrt(dx * dx + dz * dz);
        const falloff = Math.max(0, Math.min(1, 1 - Math.max(0, d - 0.52) / 0.34));
        const e = fbm(x * 0.07, z * 0.07);
        const m = fbm(x * 0.032 + 120, z * 0.032 - 87);
        const mountain = Math.max(0, Math.min(1, (m - 0.45) / 0.22));
        let h = (5 + e * 6 + Math.pow(mountain, 1.4) * (14 + e * 34)) * falloff;
        const hi = Math.max(0, Math.floor(h));
        const top = Math.max(1, hi);
        for (let y = 0; y <= top; y++) {
          let id;
          if (y === 0) {
            id = B.PIEDRA;
          } else if (y === top) {
            if (top > 26) id = B.NIEVE;
            else if (top <= WATER_LEVEL + 1) id = B.ARENA;
            else id = B.GRASS;
          } else if (y >= top - 3) {
            if (top > 26) id = B.PIEDRA;
            else if (top <= WATER_LEVEL + 1) id = B.ARENA;
            else id = B.TIERRA;
          } else {
            id = B.PIEDRA;
            const r = hashRand(x, y, z, 7);
            const oreChance = mountain > 0.4 ? 0.1 : 0.035;
            if (r < oreChance) id = B.MINERAL;
          }
          this.set(x, y, z, id);
        }
        if (top > WATER_LEVEL + 1 && top <= 26 && falloff > 0.95 && hashRand(x, 0, z, 42) < 0.012) {
          this.plantTree(x, top + 1, z);
        }
      }
    }
    this.flattenZone(38, 58, 62, 78, 8);
    this.carveRiver();
  }

  flattenZone(x1, z1, x2, z2, h) {
    for (let x = x1; x <= x2; x++) {
      for (let z = z1; z <= z2; z++) {
        for (let y = h + 1; y < WORLD_HEIGHT; y++) {
          if (this.get(x, y, z) !== B.AIR) this.set(x, y, z, B.AIR);
        }
        for (let y = 1; y < h; y++) {
          if (this.get(x, y, z) === B.AIR) this.set(x, y, z, B.TIERRA);
        }
        this.set(x, h, z, B.GRASS);
      }
    }
  }

  carveRiver() {
    for (let x = 0; x < ISLAND_SIZE; x++) {
      const zc = 26 + Math.sin(x * 0.09) * 8 + Math.sin(x * 0.023) * 5;
      for (let z = Math.floor(zc - 2.4); z <= Math.ceil(zc + 2.4); z++) {
        if (z < 0 || z >= ISLAND_SIZE) continue;
        const edge = Math.abs(z - zc);
        for (let y = 3; y <= 14; y++) {
          if (this.get(x, y, z) !== B.AIR) this.set(x, y, z, B.AIR);
        }
        if (edge <= 1.4) this.set(x, 2, z, B.ARENA);
      }
    }
  }

  plantTree(x, y, z) {
    const th = 4 + Math.floor(hashRand(x, y, z, 9) * 2);
    for (let i = 0; i < th; i++) this.set(x, y + i, z, B.MADERA);
    const topY = y + th;
    for (let ly = topY - 2; ly <= topY + 1; ly++) {
      const r = ly >= topY ? 1 : 2;
      for (let lx = -r; lx <= r; lx++) {
        for (let lz = -r; lz <= r; lz++) {
          if (Math.abs(lx) === r && Math.abs(lz) === r && r > 1) continue;
          if (lx === 0 && lz === 0 && ly < topY) continue;
          if (this.get(x + lx, ly, z + lz) === B.AIR) this.set(x + lx, ly, z + lz, B.HOJA);
        }
      }
    }
  }
}
