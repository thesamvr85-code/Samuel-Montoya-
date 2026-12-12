export const BLOCK = {
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  WOOD: 4,
  LEAVES: 5,
  WATER: 6,
  SAND: 7,
  PLANKS: 8,
  BEDROCK: 9
};

export const BLOCKS = {
  [BLOCK.GRASS]: { name: 'Césped', color: 0x6abe30, sound: 'soft' },
  [BLOCK.DIRT]: { name: 'Tierra', color: 0x8b5a2b, sound: 'soft' },
  [BLOCK.STONE]: { name: 'Piedra', color: 0x9a9a9a, sound: 'stone' },
  [BLOCK.WOOD]: { name: 'Madera', color: 0xa0522d, sound: 'wood' },
  [BLOCK.LEAVES]: { name: 'Hojas', color: 0x3e8926, sound: 'wood' },
  [BLOCK.WATER]: { name: 'Agua', color: 0x3b6fd4, sound: 'soft' },
  [BLOCK.SAND]: { name: 'Arena', color: 0xe8d59a, sound: 'sand' },
  [BLOCK.PLANKS]: { name: 'Tablones', color: 0xb08850, sound: 'wood' },
  [BLOCK.BEDROCK]: { name: 'Lecho', color: 0x2b2b2b, sound: 'stone' }
};

export const HOTBAR = [BLOCK.DIRT, BLOCK.STONE, BLOCK.WOOD, BLOCK.PLANKS];

export const FACE_SHADE = {
  top: 1.0,
  bottom: 0.55,
  north: 0.8,
  south: 0.8,
  east: 0.7,
  west: 0.7
};

export const UNBREAKABLE = new Set([BLOCK.BEDROCK]);
