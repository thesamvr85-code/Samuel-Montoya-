import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', 'texturepack', 'LiaCraftRP');
const BLOCKS_DIR = join(ROOT, 'textures', 'blocks', 'liacraft');
const SIZE = 32;

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePNG(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 4)] = 0;
    rgba.copy(raw, y * (1 + width * 4) + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

function hexToRgb(hex) {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeGrid(kind) {
  let seed = kind.length * 7919 + SIZE;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return (seed % 1000) / 1000;
  };
  const grid = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      let v = 255;
      if (kind === 'speckle') v = 255 - rand() * 26;
      else if (kind === 'blotch') v = 235 - rand() * 42;
      else if (kind === 'grainV') v = 238 - (x % 4 === 0 ? 26 : 0) - rand() * 14;
      else if (kind === 'grainH') v = 238 - (y % 4 === 0 ? 26 : 0) - rand() * 14;
      else if (kind === 'stripes') v = y % 8 < 3 ? 214 - rand() * 14 : 250 - rand() * 10;
      else if (kind === 'grid') v = x % 8 < 1 || y % 8 < 1 ? 215 : 250 - rand() * 10;
      else v = 252 - rand() * 6;
      grid[y * SIZE + x] = v;
    }
  }
  for (let x = 0; x < SIZE; x++) grid[x] *= 0.84;
  for (let y = 0; y < SIZE; y++) grid[y * SIZE] *= 0.84;
  for (let x = 0; x < SIZE; x++) grid[(SIZE - 1) * SIZE + x] = grid[(SIZE - 1) * SIZE + x] * 0.86 + 255 * 0.14;
  for (let y = 0; y < SIZE; y++) grid[y * SIZE + SIZE - 1] = grid[y * SIZE + SIZE - 1] * 0.86 + 255 * 0.14;
  return grid;
}

function tintedPNG(grid, hex) {
  const [r, g, b] = hexToRgb(hex);
  const rgba = Buffer.alloc(SIZE * SIZE * 4);
  for (let i = 0; i < SIZE * SIZE; i++) {
    const f = grid[i] / 255;
    rgba[i * 4] = Math.min(255, Math.round(r * f));
    rgba[i * 4 + 1] = Math.min(255, Math.round(g * f));
    rgba[i * 4 + 2] = Math.min(255, Math.round(b * f));
    rgba[i * 4 + 3] = 255;
  }
  return rgba;
}

function biomeCorrectedPNG(grid, hex, biomeHex) {
  const [r, g, b] = hexToRgb(hex);
  const [br, bg, bb] = Array.isArray(biomeHex) ? biomeHex : hexToRgb(biomeHex);
  const rgba = Buffer.alloc(SIZE * SIZE * 4);
  for (let i = 0; i < SIZE * SIZE; i++) {
    const f = grid[i] / 255;
    const want = [Math.min(255, r * f), Math.min(255, g * f), Math.min(255, b * f)];
    rgba[i * 4] = Math.max(0, Math.min(255, Math.round((want[0] * 255) / br)));
    rgba[i * 4 + 1] = Math.max(0, Math.min(255, Math.round((want[1] * 255) / bg)));
    rgba[i * 4 + 2] = Math.max(0, Math.min(255, Math.round((want[2] * 255) / bb)));
    rgba[i * 4 + 3] = 255;
  }
  return rgba;
}

function baseRGBA(hex) {
  const rgba = Buffer.alloc(SIZE * SIZE * 4);
  const [r, g, b] = hexToRgb(hex);
  for (let i = 0; i < SIZE * SIZE; i++) {
    rgba[i * 4] = r;
    rgba[i * 4 + 1] = g;
    rgba[i * 4 + 2] = b;
    rgba[i * 4 + 3] = 255;
  }
  return rgba;
}

function paintNoise(rgba, hex, seed, min, max) {
  const [r, g, b] = hexToRgb(hex);
  const rand = mulberry(seed);
  for (let i = 0; i < SIZE * SIZE; i++) {
    const f = min + rand() * (max - min);
    rgba[i * 4] = Math.min(255, Math.round(r * f));
    rgba[i * 4 + 1] = Math.min(255, Math.round(g * f));
    rgba[i * 4 + 2] = Math.min(255, Math.round(b * f));
  }
}

function paintRect(rgba, x0, y0, w, h, hex, alpha = 255) {
  const [r, g, b] = hexToRgb(hex);
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0; x < x0 + w; x++) {
      if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) continue;
      const i = y * SIZE + x;
      rgba[i * 4] = r;
      rgba[i * 4 + 1] = g;
      rgba[i * 4 + 2] = b;
      rgba[i * 4 + 3] = alpha;
    }
  }
}

function paintBorder(rgba) {
  for (let x = 0; x < SIZE; x++) {
    for (const y of [0, SIZE - 1]) shade(rgba, x, y, x === 0 || x === SIZE - 1 ? 1 : y === 0 ? 0.84 : 1.14);
  }
  for (let y = 0; y < SIZE; y++) {
    for (const x of [0, SIZE - 1]) shade(rgba, x, y, x === 0 ? 0.84 : 1.14);
  }
}

function shade(rgba, x, y, f) {
  const i = y * SIZE + x;
  rgba[i * 4] = Math.max(0, Math.min(255, Math.round(rgba[i * 4] * f)));
  rgba[i * 4 + 1] = Math.max(0, Math.min(255, Math.round(rgba[i * 4 + 1] * f)));
  rgba[i * 4 + 2] = Math.max(0, Math.min(255, Math.round(rgba[i * 4 + 2] * f)));
}

function texSimple(kind, hex) {
  return tintedPNG(makeGrid(kind), hex);
}

function texBiome(kind, hex, biomeHex) {
  return biomeCorrectedPNG(makeGrid(kind), hex, biomeHex);
}

function texCopperOre() {
  const rgba = tintedPNG(makeGrid('blotch'), 0x9aa0a8);
  const rand = mulberry(20240611);
  for (let c = 0; c < 7; c++) {
    const cx = 3 + Math.floor(rand() * 25);
    const cy = 3 + Math.floor(rand() * 25);
    paintRect(rgba, cx, cy, 2, 2, 0xB87333);
    paintRect(rgba, cx + (rand() < 0.5 ? -1 : 2), cy + Math.floor(rand() * 2), 1, 1, 0xB87333);
    paintRect(rgba, cx, cy, 1, 1, 0xd89a5e);
  }
  paintBorder(rgba);
  return rgba;
}

function texGrassSide() {
  const rgba = tintedPNG(makeGrid('blotch'), 0x96683a);
  const strip = tintedPNG(makeGrid('speckle'), 0x6abe30);
  const rand = mulberry(7919);
  for (let y = 0; y < 6; y++) {
    for (let x = 0; x < SIZE; x++) {
      const dip = y >= 4 && rand() < 0.55;
      if (y < 4 || !dip) {
        const i = y * SIZE + x;
        const s = y * SIZE + x;
        rgba[i * 4] = strip[s * 4];
        rgba[i * 4 + 1] = strip[s * 4 + 1];
        rgba[i * 4 + 2] = strip[s * 4 + 2];
        rgba[i * 4 + 3] = 255;
      }
    }
  }
  paintBorder(rgba);
  return rgba;
}

function texSnowSide() {
  const rgba = tintedPNG(makeGrid('blotch'), 0x96683a);
  const snow = tintedPNG(makeGrid('plain'), 0xf6fcff);
  const rand = mulberry(104729);
  for (let y = 0; y < 6; y++) {
    for (let x = 0; x < SIZE; x++) {
      const dip = y >= 4 && rand() < 0.55;
      if (y < 4 || !dip) {
        const i = y * SIZE + x;
        const s = y * SIZE + x;
        rgba[i * 4] = snow[s * 4];
        rgba[i * 4 + 1] = snow[s * 4 + 1];
        rgba[i * 4 + 2] = snow[s * 4 + 2];
        rgba[i * 4 + 3] = 255;
      }
    }
  }
  paintBorder(rgba);
  return rgba;
}

const GLYPHS = {
  L: [[1, 0, 0], [1, 0, 0], [1, 0, 0], [1, 0, 0], [1, 1, 1]],
  I: [[1, 1, 1], [0, 1, 0], [0, 1, 0], [0, 1, 0], [1, 1, 1]],
  A: [[1, 1, 1], [1, 0, 1], [1, 1, 1], [1, 0, 1], [1, 0, 1]]
};

function texTntSide() {
  const rgba = tintedPNG(makeGrid('stripes'), 0xd23b2e);
  paintRect(rgba, 0, 10, SIZE, 12, 0xeadfae);
  paintNoiseRect(rgba, 10, 12, SIZE, 0xeadfae, 214, 250, 555);
  const word = ['L', 'I', 'A'];
  for (let k = 0; k < 3; k++) {
    const glyph = GLYPHS[word[k]];
    const gx = 9 + k * 6;
    for (let gy = 0; gy < 5; gy++) {
      for (let gxx = 0; gxx < 3; gxx++) {
        if (glyph[gy][gxx]) paintRect(rgba, gx + gxx, 13 + gy, 1, 1, 0x2b2b2b);
      }
    }
  }
  paintBorder(rgba);
  return rgba;
}

function paintNoiseRect(rgba, y0, h, size, hex, min, max, seed) {
  const [r, g, b] = hexToRgb(hex);
  const rand = mulberry(seed);
  for (let y = y0; y < y0 + h; y++) {
    for (let x = 0; x < size; x++) {
      const f = (min + rand() * (max - min)) / 255;
      const i = y * SIZE + x;
      rgba[i * 4] = Math.min(255, Math.round(r * f));
      rgba[i * 4 + 1] = Math.min(255, Math.round(g * f));
      rgba[i * 4 + 2] = Math.min(255, Math.round(b * f));
    }
  }
}

function texTntTop() {
  const rgba = tintedPNG(makeGrid('stripes'), 0xd23b2e);
  paintRect(rgba, 6, 6, 20, 20, 0xeadfae);
  paintNoiseRect(rgba, 6, 20, 20, 0xeadfae, 214, 250, 89);
  paintRect(rgba, 13, 13, 6, 6, 0x4a4a4a);
  paintRect(rgba, 15, 15, 2, 2, 0x1f1f1f);
  paintBorder(rgba);
  return rgba;
}

function texGlass() {
  const rgba = Buffer.alloc(SIZE * SIZE * 4);
  const [r, g, b] = hexToRgb(0xbfeef5);
  for (let i = 0; i < SIZE * SIZE; i++) {
    rgba[i * 4] = Math.min(255, r + 20);
    rgba[i * 4 + 1] = Math.min(255, g + 10);
    rgba[i * 4 + 2] = Math.min(255, b + 6);
    rgba[i * 4 + 3] = 52;
  }
  paintRect(rgba, 0, 0, SIZE, 2, 0xbfeef5, 255);
  paintRect(rgba, 0, SIZE - 2, SIZE, 2, 0xbfeef5, 255);
  paintRect(rgba, 0, 0, 2, SIZE, 0xbfeef5, 255);
  paintRect(rgba, SIZE - 2, 0, 2, SIZE, 0xbfeef5, 255);
  for (let d = 4; d < 14; d++) {
    paintRect(rgba, d, 20 - d, 2, 2, 0xffffff, 150);
    paintRect(rgba, 18 - d + 8, 30 - d, 1, 1, 0xffffff, 110);
  }
  paintBorderAlpha(rgba);
  return rgba;
}

function paintBorderAlpha(rgba) {
  for (let x = 0; x < SIZE; x++) {
    dim(rgba, x, 0, 0.84);
    bright(rgba, x, SIZE - 1, 1.14);
  }
  for (let y = 0; y < SIZE; y++) {
    dim(rgba, 0, y, 0.84);
    bright(rgba, SIZE - 1, y, 1.14);
  }
}

function dim(rgba, x, y, f) {
  const i = y * SIZE + x;
  for (let c = 0; c < 3; c++) rgba[i * 4 + c] = Math.round(rgba[i * 4 + c] * f);
}

function bright(rgba, x, y, f) {
  const i = y * SIZE + x;
  for (let c = 0; c < 3; c++) rgba[i * 4 + c] = Math.max(0, Math.min(255, Math.round(rgba[i * 4 + c] * f + 255 * 0.14)));
}

function texPackIcon() {
  const W = 128;
  const rgba = Buffer.alloc(W * W * 4);
  const put = (x, y, hex, a = 255) => {
    if (x < 0 || y < 0 || x >= W || y >= W) return;
    const i = y * W + x;
    const [r, g, b] = hexToRgb(hex);
    rgba[i * 4] = r;
    rgba[i * 4 + 1] = g;
    rgba[i * 4 + 2] = b;
    rgba[i * 4 + 3] = a;
  };
  const rect = (x0, y0, w, h, hex, a = 255) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) put(x, y, hex, a);
  };
  const rand = mulberry(31337);
  for (let i = 0; i < W * W; i++) {
    const f = 0.82 + rand() * 0.32;
    put(i % W, Math.floor(i / W), 0x4F4F4F, 255);
    for (let c = 0; c < 3; c++) rgba[i * 4 + c] = Math.min(255, Math.round(rgba[i * 4 + c] * f));
  }
  rect(0, 0, W, 3, 0x3a3a3a);
  rect(0, W - 3, W, 3, 0x5e5e5e);
  rect(0, 0, 3, W, 0x3a3a3a);
  rect(W - 3, 0, 3, W, 0x5e5e5e);
  rect(30, 24, 68, 80, 0xA0522D);
  rect(36, 30, 56, 68, 0x08333a);
  rect(40, 34, 48, 60, 0x00ffff);
  rect(46, 48, 10, 16, 0x003640);
  rect(72, 48, 10, 16, 0x003640);
  rect(50, 74, 28, 5, 0x003640);
  rect(62, 8, 5, 18, 0xB87333);
  rect(60, 2, 9, 7, 0x00ffff);
  rect(24, 40, 8, 34, 0xB87333);
  rect(96, 40, 8, 34, 0xB87333);
  rect(44, 108, 40, 12, 0x6b3d20);
  rect(48, 112, 8, 5, 0x00ffff);
  rect(58, 112, 8, 5, 0x00ffff);
  rect(68, 112, 8, 5, 0x00ffff);
  return encodePNG(W, W, rgba);
}

const PACKS = [
  ['grass_top.png', () => texBiome('speckle', 0x6abe30, [145, 189, 89])],
  ['dirt.png', () => texSimple('blotch', 0x96683a)],
  ['stone.png', () => texSimple('blotch', 0x9aa0a8)],
  ['cobblestone.png', () => texSimple('grid', 0x9aa0a8)],
  ['sand.png', () => texSimple('speckle', 0xeadfae)],
  ['snow.png', () => texSimple('plain', 0xf6fcff)],
  ['gravel.png', () => texSimple('blotch', 0x8a8f96)],
  ['planks_oak.png', () => texSimple('grainV', 0xA0522D)],
  ['log_oak.png', () => texSimple('grainV', 0x6b3d20)],
  ['log_oak_top.png', () => texSimple('grainH', 0xA0522D)],
  ['leaves_oak.png', () => texBiome('speckle', 0x4a9e2f, [119, 171, 47])],
  ['leaves_oak_opaque.png', () => texBiome('speckle', 0x4a9e2f, [119, 171, 47])],
  ['copper_ore.png', texCopperOre],
  ['raw_copper_block.png', () => texSimple('blotch', 0xB87333)],
  ['copper_block.png', () => texSimple('grainH', 0xB87333)],
  ['exposed_copper.png', () => texSimple('grainH', 0xC69572)],
  ['weathered_copper.png', () => texSimple('grainH', 0x5d8a6e)],
  ['oxidized_copper.png', () => texSimple('grainH', 0x4f9e83)],
  ['iron_block.png', () => texSimple('blotch', 0x4F4F4F)],
  ['tnt_side.png', texTntSide],
  ['tnt_top.png', texTntTop],
  ['tnt_bottom.png', () => texSimple('plain', 0x8e1f16)],
  ['glass.png', texGlass],
  ['diamond_block.png', () => texSimple('grid', 0x00ffff)],
  ['coal_block.png', () => texSimple('grid', 0x223344)],
  ['grass_side.png', texGrassSide]
];

const SNOW_SIDE = ['grass_side_snowed.png', texSnowSide];

mkdirSync(BLOCKS_DIR, { recursive: true });

const manifest = {
  format_version: 2,
  header: {
    name: 'LiaCraft Textures',
    description: 'Texturas oficiales de LiaCraft: estilo robot LiaBot low-poly con cian energético, cobre y acero.',
    uuid: 'e9212fa2-7ff5-410f-bbc2-4d76ad1c77e5',
    version: [1, 0, 0],
    min_engine_version: [1, 16, 0]
  },
  modules: [
    {
      type: 'resources',
      uuid: '6eb73e81-fff4-42ae-943b-d5d55c9d313e',
      version: [1, 0, 0]
    }
  ]
};
writeFileSync(join(ROOT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

const V = 'textures/blocks/';
const L = 'textures/blocks/liacraft/';
const terrainTexture = {
  resource_pack_name: 'liacraft',
  texture_name: 'atlas.terrain',
  padding: 8,
  num_mip_levels: 4,
  texture_data: {
    grass_side: { textures: L + 'grass_side' },
    grass_carried: { textures: L + 'grass_side' },
    dirt: { textures: [L + 'dirt', V + 'coarse_dirt'] },
    stone: { textures: [L + 'stone', V + 'stone_granite', V + 'stone_granite_smooth', V + 'stone_diorite', V + 'stone_diorite_smooth', V + 'stone_andesite', V + 'stone_andesite_smooth'] },
    cobblestone: { textures: L + 'cobblestone' },
    sand: { textures: [L + 'sand', V + 'red_sand'] },
    snow: { textures: L + 'snow' },
    gravel: { textures: L + 'gravel' },
    oak_planks: { textures: L + 'planks_oak' },
    planks: { textures: [L + 'planks_oak', V + 'planks_spruce', V + 'planks_birch', V + 'planks_jungle', V + 'planks_acacia', V + 'planks_big_oak'] },
    oak_log_side: { textures: L + 'log_oak' },
    log_side: { textures: [L + 'log_oak', V + 'log_spruce', V + 'log_birch', V + 'log_jungle'] },
    oak_log_top: { textures: L + 'log_oak_top' },
    log_top: { textures: [L + 'log_oak_top', V + 'log_spruce_top', V + 'log_birch_top', V + 'log_jungle_top'] },
    oak_leaves: { textures: [L + 'leaves_oak', L + 'leaves_oak_opaque'] },
    leaves: { textures: [L + 'leaves_oak', V + 'leaves_spruce', V + 'leaves_birch', V + 'leaves_jungle', L + 'leaves_oak_opaque', V + 'leaves_spruce_opaque', V + 'leaves_birch_opaque', V + 'leaves_jungle_opaque'] },
    copper_ore: { textures: L + 'copper_ore' },
    copper_block: { textures: L + 'copper_block' },
    exposed_copper: { textures: L + 'exposed_copper' },
    weathered_copper: { textures: L + 'weathered_copper' },
    oxidized_copper: { textures: L + 'oxidized_copper' },
    raw_copper_block: { textures: L + 'raw_copper_block' },
    iron_block: { textures: L + 'iron_block' },
    tnt_side: { textures: L + 'tnt_side' },
    tnt_top: { textures: L + 'tnt_top' },
    tnt_bottom: { textures: L + 'tnt_bottom' },
    glass: { textures: L + 'glass' },
    diamond_block: { textures: L + 'diamond_block' },
    coal_block: { textures: L + 'coal_block' }
  }
};
mkdirSync(join(ROOT, 'textures'), { recursive: true });
writeFileSync(join(ROOT, 'textures', 'terrain_texture.json'), JSON.stringify(terrainTexture, null, 2) + '\n');

writeFileSync(join(ROOT, 'pack_icon.png'), texPackIcon());

for (const [name, gen] of PACKS) {
  writeFileSync(join(BLOCKS_DIR, name), encodePNG(SIZE, SIZE, gen()));
}

const [snowName, snowGen] = SNOW_SIDE;
writeFileSync(join(ROOT, 'textures', 'blocks', snowName), encodePNG(SIZE, SIZE, snowGen()));

console.log('LiaCraft texture pack generated in texturepack/LiaCraftRP (' + (PACKS.length + 1) + ' block textures)');
