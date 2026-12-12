export const BLOCK = {
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  WOOD: 4,
  LEAVES: 5,
  WATER: 6,
  SAND: 7
};

export const BLOCKS = {
  [BLOCK.GRASS]: { name: 'Césped', color: 0x6abe30 },
  [BLOCK.DIRT]: { name: 'Tierra', color: 0x8b5a2b },
  [BLOCK.STONE]: { name: 'Piedra', color: 0x9a9a9a },
  [BLOCK.WOOD]: { name: 'Madera', color: 0xa0522d },
  [BLOCK.LEAVES]: { name: 'Hojas', color: 0x3e8926 },
  [BLOCK.WATER]: { name: 'Agua', color: 0x3b6fd4 },
  [BLOCK.SAND]: { name: 'Arena', color: 0xe8d59a }
};

export const HOTBAR = [BLOCK.DIRT, BLOCK.STONE, BLOCK.WOOD];

export const FACE_SHADE = {
  top: 1.0,
  bottom: 0.55,
  north: 0.8,
  south: 0.8,
  east: 0.7,
  west: 0.7
};
