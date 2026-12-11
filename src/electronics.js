import { B, BLOCKS } from './blocks.js';

const COPPER_ON = 0xffd98a;
const COPPER_OFF = 0xB87333;
const CHIP_ON = 0x39d7ff;
const CHIP_OFF = 0x223344;
const SCREEN_ON = 0x00FFFF;
const SCREEN_OFF = 0x0b3f4a;
const TNT_FUSE = 0xffffff;
const SWITCH_ON = 0x9dff5a;
const SWITCH_OFF = 0x6b8f4a;

const NEIGHBORS = [
  [1, 0, 0], [-1, 0, 0],
  [0, 1, 0], [0, -1, 0],
  [0, 0, 1], [0, 0, -1]
];

export class Electronics {
  constructor(world, cm, onExplode) {
    this.world = world;
    this.cm = cm;
    this.onExplode = onExplode;
    this.energized = new Set();
    this.fuses = new Map();
    this.prevRepeaters = new Map();
    this.switchColors = new Map();
    this.tickCount = 0;
  }

  typeAt(k) {
    return this.world.components.get(k) || 0;
  }

  neighborsOf(k) {
    const [x, y, z] = k.split(',').map(Number);
    const out = [];
    for (const [dx, dy, dz] of NEIGHBORS) {
      const nk = (x + dx) + ',' + (y + dy) + ',' + (z + dz);
      out.push([nk, this.typeAt(nk)]);
    }
    return out;
  }

  tick() {
    this.tickCount++;
    const world = this.world;

    for (const [rk, rep] of world.repeaters) {
      rep.out = rep.in;
    }

    const newE = new Set();
    const queue = [];
    const sources = new Set();

    for (const tk of world.torches) sources.add(tk);
    for (const [rk, rep] of world.repeaters) {
      if (rep.out) sources.add(rk);
    }
    for (const [sk, on] of world.switches) {
      if (on) sources.add(sk);
      const want = on ? SWITCH_ON : SWITCH_OFF;
      if (this.switchColors.get(sk) !== want) {
        this.switchColors.set(sk, want);
        this.cm.paint(sk, want);
      }
    }

    for (const s of sources) {
      for (const [nk, type] of this.neighborsOf(s)) {
        if ((type === B.COBRE || type === B.CHIP) && !newE.has(nk)) {
          newE.add(nk);
          queue.push(nk);
        }
      }
    }

    while (queue.length) {
      const k = queue.pop();
      for (const [nk, type] of this.neighborsOf(k)) {
        if ((type === B.COBRE || type === B.CHIP) && !newE.has(nk)) {
          newE.add(nk);
          queue.push(nk);
        }
      }
    }

    for (const [rk, rep] of world.repeaters) {
      let input = false;
      for (const [nk, type] of this.neighborsOf(rk)) {
        if (type === B.ANTORCHA || newE.has(nk)) {
          input = true;
          break;
        }
        if (type === B.REPETIDOR) {
          const other = world.repeaters.get(nk);
          if (other && other.out) {
            input = true;
            break;
          }
        }
      }
      rep.in = input;
    }

    for (const k of this.energized) {
      if (!newE.has(k)) this.paintComponent(k, false);
    }
    for (const k of newE) {
      if (!this.energized.has(k)) this.paintComponent(k, true);
    }
    this.energized = newE;

    for (const [k, id] of world.components) {
      if (id === B.PANTALLA || id === B.MOTOR) {
        let powered = sources.has(k);
        if (!powered) {
          for (const [nk] of this.neighborsOf(k)) {
            if (newE.has(nk) || sources.has(nk)) {
              powered = true;
              break;
            }
          }
        }
        const key = 'pwr:' + k;
        const was = this.prevRepeaters.get(key) || false;
        if (powered !== was) {
          this.prevRepeaters.set(key, powered);
          if (id === B.PANTALLA) this.cm.paint(k, powered ? SCREEN_ON : SCREEN_OFF);
          if (id === B.MOTOR) {
            const [x, y, z] = k.split(',').map(Number);
            this.cm.setMotorPowered(x, y, z, powered);
          }
        }
      }
      if (id === B.TNT) {
        let powered = sources.has(k);
        if (!powered) {
          for (const [nk] of this.neighborsOf(k)) {
            if (newE.has(nk) || sources.has(nk)) {
              powered = true;
              break;
            }
          }
        }
        if (powered && !this.fuses.has(k) && this.tickCount > 1) {
          this.fuses.set(k, 2);
          this.cm.paint(k, TNT_FUSE);
        }
      }
    }

    for (const [k, t] of [...this.fuses]) {
      const nt = t - 1;
      if (nt <= 0) {
        this.fuses.delete(k);
        this.explode(k);
      } else {
        this.fuses.set(k, nt);
      }
    }
  }

  paintComponent(k, on) {
    const t = this.typeAt(k);
    if (t === B.COBRE) this.cm.paint(k, on ? COPPER_ON : COPPER_OFF);
    else if (t === B.CHIP) this.cm.paint(k, on ? CHIP_ON : CHIP_OFF);
  }

  explode(k) {
    const [cx, cy, cz] = k.split(',').map(Number);
    const R = 3;
    for (let x = cx - R; x <= cx + R; x++) {
      for (let y = cy - R; y <= cy + R; y++) {
        for (let z = cz - R; z <= cz + R; z++) {
          const dx = x - cx, dy = y - cy, dz = z - cz;
          if (dx * dx + dy * dy + dz * dz > R * R) continue;
          const id = this.world.get(x, y, z);
          if (id === B.AIR || y === 0) continue;
          if (id === B.TNT) {
            this.cm.markDirty(x, z);
            continue;
          }
          this.world.set(x, y, z, B.AIR);
          this.cm.markDirty(x, z);
        }
      }
    }
    for (const [k2, id] of [...this.world.components]) {
      if (id === B.TNT) {
        const [x, y, z] = k2.split(',').map(Number);
        const dx = x - cx, dy = y - cy, dz = z - cz;
        if (dx * dx + dy * dy + dz * dz <= R * R * 2 && !this.fuses.has(k2)) {
          this.fuses.set(k2, 2);
          this.cm.paint(k2, TNT_FUSE);
        }
      }
    }
    if (this.onExplode) this.onExplode(cx, cy, cz);
  }
}
