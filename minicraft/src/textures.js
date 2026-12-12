import * as THREE from 'three';

const TILE = 16;
const COLS = 6;
const ROWS = 4;

function lcg(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return (s % 1000) / 1000;
  };
}

const PAINTERS = {
  grass_top(c, rnd) {
    c.fillStyle = '#6abe30';
    c.fillRect(0, 0, 16, 16);
    for (let i = 0; i < 40; i++) {
      c.fillStyle = rnd() > 0.5 ? '#5aad28' : '#79cf42';
      c.fillRect(Math.floor(rnd() * 16), Math.floor(rnd() * 16), 1, 1);
    }
  },
  grass_side(c, rnd) {
    c.fillStyle = '#8b5a2b';
    c.fillRect(0, 0, 16, 16);
    c.fillStyle = '#6abe30';
    c.fillRect(0, 0, 16, 4);
    for (let x = 0; x < 16; x++) {
      if (rnd() > 0.5) c.fillRect(x, 4, 1, 1);
      if (rnd() > 0.75) c.fillRect(x, 5, 1, 1);
    }
    for (let i = 0; i < 24; i++) {
      c.fillStyle = rnd() > 0.5 ? '#7a4c22' : '#96653a';
      c.fillRect(Math.floor(rnd() * 16), 6 + Math.floor(rnd() * 10), 1, 1);
    }
  },
  dirt(c, rnd) {
    c.fillStyle = '#8b5a2b';
    c.fillRect(0, 0, 16, 16);
    for (let i = 0; i < 32; i++) {
      c.fillStyle = rnd() > 0.5 ? '#7a4c22' : '#9c6a38';
      c.fillRect(Math.floor(rnd() * 16), Math.floor(rnd() * 16), 1, 1);
    }
  },
  stone(c, rnd) {
    c.fillStyle = '#9a9a9a';
    c.fillRect(0, 0, 16, 16);
    for (let i = 0; i < 34; i++) {
      c.fillStyle = rnd() > 0.5 ? '#8a8a8a' : '#ababab';
      c.fillRect(Math.floor(rnd() * 16), Math.floor(rnd() * 16), 1, 1);
    }
    for (let i = 0; i < 4; i++) {
      c.fillStyle = '#828282';
      c.fillRect(Math.floor(rnd() * 12), Math.floor(rnd() * 14), 3, 1);
    }
  },
  log_side(c, rnd) {
    c.fillStyle = '#a0522d';
    c.fillRect(0, 0, 16, 16);
    for (let x = 0; x < 16; x += 3) {
      c.fillStyle = x % 6 === 0 ? '#8f4426' : '#b06038';
      c.fillRect(x, 0, 2, 16);
    }
    for (let i = 0; i < 14; i++) {
      c.fillStyle = rnd() > 0.5 ? '#7d3d20' : '#b87048';
      c.fillRect(Math.floor(rnd() * 16), Math.floor(rnd() * 16), 1, 2);
    }
  },
  log_top(c, rnd) {
    c.fillStyle = '#b06038';
    c.fillRect(0, 0, 16, 16);
    c.fillStyle = '#c98a5a';
    c.fillRect(3, 3, 10, 10);
    c.fillStyle = '#a0522d';
    for (let r = 1; r <= 4; r++) {
      c.fillRect(8 - r, 8 - r, r * 2, 1);
      c.fillRect(8 - r, 7 + r, r * 2, 1);
    }
  },
  leaves(c, rnd) {
    c.fillStyle = '#3e8926';
    c.fillRect(0, 0, 16, 16);
    for (let i = 0; i < 55; i++) {
      c.fillStyle = ['#2f7418', '#4da32f', '#356f1e', '#57b436'][Math.floor(rnd() * 4)];
      c.fillRect(Math.floor(rnd() * 16), Math.floor(rnd() * 16), 1, 1);
    }
  },
  water(c, rnd) {
    c.fillStyle = '#3b6fd4';
    c.fillRect(0, 0, 16, 16);
    for (let i = 0; i < 18; i++) {
      c.fillStyle = rnd() > 0.5 ? '#4a7fe0' : '#3262c4';
      c.fillRect(Math.floor(rnd() * 14), Math.floor(rnd() * 16), 3, 1);
    }
  },
  sand(c, rnd) {
    c.fillStyle = '#e8d59a';
    c.fillRect(0, 0, 16, 16);
    for (let i = 0; i < 30; i++) {
      c.fillStyle = rnd() > 0.5 ? '#dcc98a' : '#f2e2ae';
      c.fillRect(Math.floor(rnd() * 16), Math.floor(rnd() * 16), 1, 1);
    }
  },
  planks(c, rnd) {
    c.fillStyle = '#b08850';
    c.fillRect(0, 0, 16, 16);
    for (let y = 0; y < 16; y += 4) {
      c.fillStyle = '#946e3e';
      c.fillRect(0, y, 16, 1);
      c.fillStyle = '#a37c48';
      c.fillRect(Math.floor(rnd() * 12) + 2, y + 1, 1, 3);
    }
  },
  bedrock(c, rnd) {
    c.fillStyle = '#2b2b2b';
    c.fillRect(0, 0, 16, 16);
    for (let i = 0; i < 45; i++) {
      c.fillStyle = rnd() > 0.5 ? '#1c1c1c' : '#4a4a4a';
      c.fillRect(Math.floor(rnd() * 16), Math.floor(rnd() * 16), 2, 1);
    }
  },
  coal_ore(c, rnd) {
    PAINTERS.stone(c, rnd);
    for (let i = 0; i < 5; i++) {
      const x = 2 + Math.floor(rnd() * 11);
      const y = 2 + Math.floor(rnd() * 11);
      c.fillStyle = '#1a1a1a';
      c.fillRect(x, y, 2, 2);
      c.fillStyle = '#333';
      c.fillRect(x, y, 1, 1);
    }
  },
  iron_ore(c, rnd) {
    PAINTERS.stone(c, rnd);
    for (let i = 0; i < 5; i++) {
      const x = 2 + Math.floor(rnd() * 11);
      const y = 2 + Math.floor(rnd() * 11);
      c.fillStyle = '#d8a172';
      c.fillRect(x, y, 2, 2);
      c.fillStyle = '#e8bd93';
      c.fillRect(x, y, 1, 1);
    }
  },
  furnace(c, rnd) {
    PAINTERS.stone(c, rnd);
    c.fillStyle = '#1a1a1a';
    c.fillRect(4, 8, 8, 6);
    c.fillStyle = '#ff8c00';
    c.fillRect(5, 11, 6, 2);
    c.fillStyle = '#ffd700';
    c.fillRect(6, 12, 4, 1);
  },
  torch(c) {
    c.fillStyle = '#6b4a2b';
    c.fillRect(6, 8, 4, 8);
    c.fillStyle = '#ffd700';
    c.fillRect(5, 4, 6, 4);
    c.fillStyle = '#fff3b0';
    c.fillRect(6, 5, 4, 2);
  },
  glow(c, rnd) {
    c.fillStyle = '#00e5e5';
    c.fillRect(0, 0, 16, 16);
    for (let i = 0; i < 25; i++) {
      c.fillStyle = rnd() > 0.5 ? '#00ffff' : '#00b8b8';
      c.fillRect(Math.floor(rnd() * 16), Math.floor(rnd() * 16), 2, 2);
    }
  },
  tnt_side(c, rnd) {
    c.fillStyle = '#c62828';
    c.fillRect(0, 0, 16, 16);
    c.fillStyle = '#e53935';
    for (let i = 0; i < 12; i++) c.fillRect(Math.floor(rnd() * 16), Math.floor(rnd() * 16), 1, 1);
    c.fillStyle = '#f5f5f5';
    c.fillRect(0, 5, 16, 6);
    c.fillStyle = '#1a1a1a';
    c.fillRect(2, 6, 3, 4);
    c.fillRect(7, 6, 3, 4);
    c.fillRect(12, 6, 3, 4);
  },
  tnt_top(c, rnd) {
    c.fillStyle = '#d94343';
    c.fillRect(0, 0, 16, 16);
    c.fillStyle = '#8f1d1d';
    c.fillRect(4, 4, 8, 8);
    c.fillStyle = '#3a2a1a';
    c.fillRect(7, 7, 2, 2);
  },
  glass(c) {
    c.clearRect(0, 0, 16, 16);
    c.fillStyle = 'rgba(210,240,250,0.28)';
    c.fillRect(0, 0, 16, 16);
    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.fillRect(0, 0, 16, 1);
    c.fillRect(0, 15, 16, 1);
    c.fillRect(0, 0, 1, 16);
    c.fillRect(15, 0, 1, 16);
    c.fillStyle = 'rgba(255,255,255,0.5)';
    c.fillRect(3, 3, 1, 5);
    c.fillRect(4, 2, 1, 3);
  },
  snow_top(c, rnd) {
    c.fillStyle = '#f4f8fb';
    c.fillRect(0, 0, 16, 16);
    for (let i = 0; i < 20; i++) {
      c.fillStyle = rnd() > 0.5 ? '#e2ecf4' : '#ffffff';
      c.fillRect(Math.floor(rnd() * 16), Math.floor(rnd() * 16), 1, 1);
    }
  },
  snow_side(c, rnd) {
    c.fillStyle = '#8b5a2b';
    c.fillRect(0, 0, 16, 16);
    c.fillStyle = '#f4f8fb';
    c.fillRect(0, 0, 16, 5);
    for (let x = 0; x < 16; x++) {
      if (rnd() > 0.6) c.fillRect(x, 5, 1, 1);
    }
    for (let i = 0; i < 18; i++) {
      c.fillStyle = rnd() > 0.5 ? '#7a4c22' : '#9c6a38';
      c.fillRect(Math.floor(rnd() * 16), 7 + Math.floor(rnd() * 9), 1, 1);
    }
  },
  cactus(c, rnd) {
    c.fillStyle = '#2f7d32';
    c.fillRect(0, 0, 16, 16);
    c.fillStyle = '#256528';
    c.fillRect(0, 0, 2, 16);
    c.fillRect(14, 0, 2, 16);
    c.fillStyle = '#d8f0c8';
    for (let i = 0; i < 7; i++) {
      c.fillRect(3 + Math.floor(rnd() * 10), Math.floor(rnd() * 16), 1, 2);
    }
  },
  wool(c, rnd) {
    c.fillStyle = '#e8e8e8';
    c.fillRect(0, 0, 16, 16);
    for (let i = 0; i < 30; i++) {
      c.fillStyle = rnd() > 0.5 ? '#dcdcdc' : '#f6f6f6';
      c.fillRect(Math.floor(rnd() * 15), Math.floor(rnd() * 15), 2, 2);
    }
  }
};

export const TILE_KINDS = Object.keys(PAINTERS);
export const TILE_INDEX = {};
TILE_KINDS.forEach((k, i) => { TILE_INDEX[k] = i; });

let atlasTexture = null;

export function makeAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = COLS * TILE;
  canvas.height = ROWS * TILE;
  const ctx = canvas.getContext('2d');
  TILE_KINDS.forEach((kind, i) => {
    const tx = (i % COLS) * TILE;
    const ty = Math.floor(i / COLS) * TILE;
    ctx.save();
    ctx.translate(tx, ty);
    ctx.beginPath();
    ctx.rect(0, 0, TILE, TILE);
    ctx.clip();
    PAINTERS[kind](ctx, lcg(kind.length * 7919 + 32));
    ctx.restore();
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  atlasTexture = tex;
  return tex;
}

export function uvRect(kind) {
  const i = TILE_INDEX[kind] || 0;
  const u0 = (i % COLS) / COLS;
  const v1 = 1 - Math.floor(i / COLS) / ROWS;
  const u1 = u0 + 1 / COLS;
  const v0 = v1 - 1 / ROWS;
  return [u0, v0, u1, v1];
}

export function getAtlas() {
  return atlasTexture;
}
