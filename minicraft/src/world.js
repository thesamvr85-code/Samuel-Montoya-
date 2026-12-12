import * as THREE from 'three';
import { BLOCK, BLOCKS, FACE_SHADE } from './blocks.js';

const FACES = [
  { dir: [0, 1, 0], corners: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], shade: 'top' },
  { dir: [0, -1, 0], corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], shade: 'bottom' },
  { dir: [0, 0, -1], corners: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]], shade: 'north' },
  { dir: [0, 0, 1], corners: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], shade: 'south' },
  { dir: [-1, 0, 0], corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], shade: 'west' },
  { dir: [1, 0, 0], corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], shade: 'east' }
];

const TREES = [[-4, -5], [5, -3], [0, 6]];

export class World {
  constructor() {
    this.data = new Map();
    this.size = 24;
    this.half = 12;
    this.group = null;
    this.generate();
  }

  key(x, y, z) {
    return x + ',' + y + ',' + z;
  }

  get(x, y, z) {
    const b = this.data.get(this.key(x, y, z));
    return b === undefined ? BLOCK.AIR : b;
  }

  set(x, y, z, id) {
    if (id === BLOCK.AIR) {
      this.data.delete(this.key(x, y, z));
    } else {
      this.data.set(this.key(x, y, z), id);
    }
  }

  solid(x, y, z) {
    const b = this.get(x, y, z);
    return b !== BLOCK.AIR && b !== BLOCK.WATER;
  }

  generate() {
    const H = this.half;
    for (let x = -H; x < H; x++) {
      for (let z = -H; z < H; z++) {
        const r = Math.sqrt(x * x + z * z);
        let h = Math.round(3 + 1.5 * Math.sin(x * 0.4) * Math.cos(z * 0.35) + Math.max(0, 11 - r) * 0.18);
        h = Math.max(1, Math.min(6, h));
        const beach = r > 9.5;
        const water = r > 11.5;
        for (let y = 0; y <= h; y++) {
          let id = BLOCK.STONE;
          if (y === h) id = beach || water ? BLOCK.SAND : BLOCK.GRASS;
          else if (y >= h - 2) id = beach ? BLOCK.SAND : BLOCK.DIRT;
          if (y === 0) id = BLOCK.BEDROCK;
          this.set(x, y, z, id);
        }
        if (water) for (let y = 1; y <= 2; y++) this.set(x, y, z, BLOCK.WATER);
      }
    }
    for (const [tx, tz] of TREES) {
      const base = this.columnTop(tx, tz);
      if (base <= 0) continue;
      for (let y = 1; y <= 3; y++) this.set(tx, base + y, tz, BLOCK.WOOD);
      for (let dx = -2; dx <= 2; dx++) {
        for (let dz = -2; dz <= 2; dz++) {
          for (let dy = 0; dy <= 2; dy++) {
            const dist = Math.abs(dx) + Math.abs(dz) + dy;
            if (dist <= 3 && !(dx === 0 && dz === 0 && dy < 1)) {
              if (this.get(tx + dx, base + 3 + dy, tz + dz) === BLOCK.AIR) {
                this.set(tx + dx, base + 3 + dy, tz + dz, BLOCK.LEAVES);
              }
            }
          }
        }
      }
    }
  }

  columnTop(x, z) {
    for (let y = 12; y >= 0; y--) {
      const b = this.get(x, y, z);
      if (b !== BLOCK.AIR && b !== BLOCK.WATER) return y;
    }
    return 0;
  }

  buildMeshes(scene) {
    if (this.group) {
      scene.remove(this.group);
      this.group.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      });
    }
    this.group = new THREE.Group();
    const solidSets = new Map();
    const waterSets = { pos: [], nor: [], col: [], idx: [] };
    const H = this.half;
    for (let x = -H; x < H; x++) {
      for (let z = -H; z < H; z++) {
        const top = this.columnTop(x, z);
        for (let y = 0; y <= top; y++) {
          const id = this.get(x, y, z);
          if (id === BLOCK.AIR) continue;
          for (const face of FACES) {
            const nx = x + face.dir[0];
            const ny = y + face.dir[1];
            const nz = z + face.dir[2];
            const n = this.get(nx, ny, nz);
            let visible;
            if (id === BLOCK.WATER) visible = n === BLOCK.AIR;
            else visible = n === BLOCK.AIR || n === BLOCK.WATER;
            if (!visible) continue;
            const base = new THREE.Color(BLOCKS[id].color);
            const s = FACE_SHADE[face.shade];
            const target = id === BLOCK.WATER ? waterSets : this.faceSet(solidSets, id);
            const idx = target.pos.length / 3;
            for (const c of face.corners) {
              target.pos.push(x + c[0], y + c[1], z + c[2]);
              target.nor.push(face.dir[0], face.dir[1], face.dir[2]);
              target.col.push(base.r * s, base.g * s, base.b * s);
            }
            target.idx.push(idx, idx + 1, idx + 2, idx, idx + 2, idx + 3);
          }
        }
      }
    }
    for (const [id, set] of solidSets) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(set.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(set.nor, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(set.col, 3));
      geo.setIndex(set.idx);
      const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData.blockId = id;
      this.group.add(mesh);
    }
    const wgeo = new THREE.BufferGeometry();
    wgeo.setAttribute('position', new THREE.Float32BufferAttribute(waterSets.pos, 3));
    wgeo.setAttribute('normal', new THREE.Float32BufferAttribute(waterSets.nor, 3));
    wgeo.setAttribute('color', new THREE.Float32BufferAttribute(waterSets.col, 3));
    wgeo.setIndex(waterSets.idx);
    const wmat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.75 });
    this.group.add(new THREE.Mesh(wgeo, wmat));
    scene.add(this.group);
  }

  faceSet(map, id) {
    if (!map.has(id)) map.set(id, { pos: [], nor: [], col: [], idx: [] });
    return map.get(id);
  }

  raycast(origin, dir, maxDist) {
    let x = Math.floor(origin.x);
    let y = Math.floor(origin.y);
    let z = Math.floor(origin.z);
    const stepX = dir.x > 0 ? 1 : -1;
    const stepY = dir.y > 0 ? 1 : -1;
    const stepZ = dir.z > 0 ? 1 : -1;
    const tDeltaX = Math.abs(1 / (dir.x || 1e-10));
    const tDeltaY = Math.abs(1 / (dir.y || 1e-10));
    const tDeltaZ = Math.abs(1 / (dir.z || 1e-10));
    let tMaxX = tDeltaX * (dir.x > 0 ? x + 1 - origin.x : origin.x - x);
    let tMaxY = tDeltaY * (dir.y > 0 ? y + 1 - origin.y : origin.y - y);
    let tMaxZ = tDeltaZ * (dir.z > 0 ? z + 1 - origin.z : origin.z - z);
    let face = [0, 0, 0];
    let t = 0;
    while (t <= maxDist) {
      const b = this.get(x, y, z);
      if (b !== BLOCK.AIR && b !== BLOCK.WATER) {
        return { x, y, z, block: b, face };
      }
      if (tMaxX < tMaxY && tMaxX < tMaxZ) {
        x += stepX;
        t = tMaxX;
        tMaxX += tDeltaX;
        face = [-stepX, 0, 0];
      } else if (tMaxY < tMaxZ) {
        y += stepY;
        t = tMaxY;
        tMaxY += tDeltaY;
        face = [0, -stepY, 0];
      } else {
        z += stepZ;
        t = tMaxZ;
        tMaxZ += tDeltaZ;
        face = [0, 0, -stepZ];
      }
    }
    return null;
  }

  intersectsPlayer(bx, by, bz, p) {
    return bx + 1 > p.x - 0.3 && bx < p.x + 0.3 &&
      by + 1 > p.y && by < p.y + 1.8 &&
      bz + 1 > p.z - 0.3 && bz < p.z + 0.3;
  }
}
