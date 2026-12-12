import * as THREE from 'three';
import { BLOCK, BLOCKS, FACE_SHADE } from './blocks.js';
import { uvRect, makeAtlas, getAtlas } from './textures.js';

const FACES = [
  { dir: [0, 1, 0], corners: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], shade: 'top', tex: 'top' },
  { dir: [0, -1, 0], corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], shade: 'bottom', tex: 'bottom' },
  { dir: [0, 0, -1], corners: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]], shade: 'north', tex: 'side' },
  { dir: [0, 0, 1], corners: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], shade: 'south', tex: 'side' },
  { dir: [-1, 0, 0], corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], shade: 'west', tex: 'side' },
  { dir: [1, 0, 0], corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], shade: 'east', tex: 'side' }
];

function hash3(x, y, z) {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) % 1000 / 1000;
}

const TREES = [[-6, -8], [7, -5], [0, 9], [-9, 3], [10, 6], [3, -10], [-3, 12], [13, -2], [-12, -4], [6, 12]];

export class World {
  constructor() {
    this.data = new Map();
    this.half = 20;
    this.group = null;
    this.solidMat = null;
    this.waterMat = null;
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
    return b !== BLOCK.AIR && b !== BLOCK.WATER && b !== BLOCK.TORCH;
  }

  generate() {
    const H = this.half;
    for (let x = -H; x < H; x++) {
      for (let z = -H; z < H; z++) {
        const r = Math.sqrt(x * x + z * z);
        let h = Math.round(4 + 2.5 * Math.sin(x * 0.3) * Math.cos(z * 0.26) + Math.max(0, 17 - r) * 0.14);
        h = Math.max(1, Math.min(9, h));
        const beach = r > 15;
        const water = r > 18.5;
        const biome = x < -7 ? 'snow' : x > 7 ? 'desert' : 'plains';
        for (let y = 0; y <= h; y++) {
          let id = BLOCK.STONE;
          if (y === h) {
            if (water || beach) id = BLOCK.SAND;
            else if (biome === 'snow') id = BLOCK.SNOW;
            else if (biome === 'desert') id = BLOCK.SAND;
            else id = BLOCK.GRASS;
          }
          else if (y >= h - 2) id = (beach || biome === 'desert') ? BLOCK.SAND : BLOCK.DIRT;
          if (y === 0) id = BLOCK.BEDROCK;
          else if (y > 0 && y < h - 2) {
            const cave = Math.sin(x * 0.28) * Math.cos(z * 0.24) * Math.sin(y * 0.55) + (hash3(x, y, z) - 0.5) * 0.55;
            if (cave > 0.62 && y > 1) id = BLOCK.AIR;
            else if (hash3(x * 3, y * 7, z * 5) < 0.045 && y < h - 3) id = BLOCK.COAL_ORE;
            else if (hash3(x * 11, y * 3, z * 13) < 0.028 && y < 6) id = BLOCK.IRON_ORE;
          }
          this.set(x, y, z, id);
        }
        if (biome === 'desert' && !water && r < 16 && hash3(x * 17, 0, z * 23) < 0.02) {
          const ch = 2 + Math.floor(hash3(x, 1, z) * 2);
          for (let y = h + 1; y <= h + ch; y++) this.set(x, y, z, BLOCK.CACTUS);
        }
        if (water) for (let y = 1; y <= 2; y++) this.set(x, y, z, BLOCK.WATER);
      }
    }
    for (const [tx, tz] of TREES) {
      const base = this.columnTop(tx, tz);
      if (base <= 0 || (this.get(tx, base, tz) !== BLOCK.GRASS && this.get(tx, base, tz) !== BLOCK.SNOW)) continue;
      for (let y = 1; y <= 3; y++) this.set(tx, base + y, tz, BLOCK.WOOD);
      for (let dx = -2; dx <= 2; dx++) {
        for (let dz = -2; dz <= 2; dz++) {
          for (let dy = 0; dy <= 2; dy++) {
            if (Math.abs(dx) + Math.abs(dz) + dy <= 3) {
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
    for (let y = 14; y >= 0; y--) {
      const b = this.get(x, y, z);
      if (b !== BLOCK.AIR && b !== BLOCK.WATER) return y;
    }
    return 0;
  }

  buildMeshes(scene) {
    if (!getAtlas()) makeAtlas();
    if (this.group) {
      scene.remove(this.group);
      this.group.traverse(o => {
        if (o.geometry) o.geometry.dispose();
      });
      if (this.solidMat) this.solidMat.dispose();
      if (this.waterMat) this.waterMat.dispose();
    }
    this.group = new THREE.Group();
    const sets = new Map();
    const H = this.half;
    for (let x = -H; x < H; x++) {
      for (let z = -H; z < H; z++) {
        const top = Math.max(this.columnTop(x, z), 2);
        for (let y = 0; y <= top; y++) {
          const id = this.get(x, y, z);
          if (id === BLOCK.AIR) continue;
          const info = BLOCKS[id];
          if (id === BLOCK.TORCH) {
            this.pushTorch(sets, x, y, z);
            continue;
          }
          for (const face of FACES) {
            const n = this.get(x + face.dir[0], y + face.dir[1], z + face.dir[2]);
            let visible;
            if (id === BLOCK.WATER) visible = n === BLOCK.AIR;
            else if (id === BLOCK.GLASS) visible = !this.opaque(n);
            else visible = !this.opaque(n);
            if (!visible) continue;
            const target = id === BLOCK.WATER ? this.faceSet(sets, 'water')
              : id === BLOCK.GLASS ? this.faceSet(sets, 'glass')
              : this.faceSet(sets, id);
            const [u0, v0, u1, v1] = uvRect(info.tex[face.tex]);
            const s = FACE_SHADE[face.shade];
            const idx = target.pos.length / 3;
            for (const c of face.corners) {
              target.pos.push(x + c[0], y + c[1], z + c[2]);
              target.nor.push(face.dir[0], face.dir[1], face.dir[2]);
              target.col.push(s, s, s);
              target.uv.push(c[0] === 1 ? u1 : u0, c[1] === 1 ? v1 : v0);
            }
            target.idx.push(idx, idx + 1, idx + 2, idx, idx + 2, idx + 3);
          }
        }
      }
    }
    this.solidMat = new THREE.MeshBasicMaterial({ map: getAtlas(), vertexColors: true });
    this.waterMat = new THREE.MeshBasicMaterial({ map: getAtlas(), vertexColors: true, transparent: true, opacity: 0.72 });
    this.glassMat = new THREE.MeshBasicMaterial({ map: getAtlas(), vertexColors: true, transparent: true });
    for (const [key, set] of sets) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(set.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(set.nor, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(set.col, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(set.uv, 2));
      geo.setIndex(set.idx);
      const mat = key === 'water' ? this.waterMat : key === 'glass' ? this.glassMat : this.solidMat;
      this.group.add(new THREE.Mesh(geo, mat));
    }
    scene.add(this.group);
  }

  pushTorch(sets, x, y, z) {
    const target = this.faceSet(sets, 'torch');
    const [u0, v0, u1, v1] = uvRect('torch');
    const w = 0.12;
    const cx = x + 0.5;
    const cz = z + 0.5;
    const x0 = cx - w;
    const x1 = cx + w;
    const z0 = cz - w;
    const z1 = cz + w;
    const y0 = y + 0.1;
    const y1 = y + 0.7;
    const quads = [
      [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]],
      [[x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1]],
      [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]],
      [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]],
      [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]]
    ];
    const uvq = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    for (const quad of quads) {
      const idx = target.pos.length / 3;
      quad.forEach((p, i) => {
        target.pos.push(p[0], p[1], p[2]);
        target.nor.push(0, 1, 0);
        target.col.push(1, 1, 1);
        target.uv.push(uvq[i][0], uvq[i][1]);
      });
      target.idx.push(idx, idx + 1, idx + 2, idx, idx + 2, idx + 3);
    }
  }

  opaque(id) {
    return id !== BLOCK.AIR && id !== BLOCK.WATER && id !== BLOCK.TORCH && id !== BLOCK.GLASS;
  }

  faceSet(map, id) {
    if (!map.has(id)) map.set(id, { pos: [], nor: [], col: [], uv: [], idx: [] });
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
