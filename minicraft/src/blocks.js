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
  BEDROCK: 9,
  COAL_ORE: 10,
  IRON_ORE: 11,
  FURNACE: 12,
  TORCH: 13,
  GLOW: 14,
  SNOW: 15,
  TNT: 16,
  GLASS: 17,
  CACTUS: 18,
  WOOL: 19
};

export const ITEM = {
  STICK: 101,
  COAL: 102,
  RAW_IRON: 103,
  IRON_INGOT: 104,
  W_PICK: 105,
  S_PICK: 106,
  I_PICK: 107,
  W_AXE: 108,
  S_AXE: 109,
  I_AXE: 110,
  W_SHOVEL: 111,
  S_SHOVEL: 112,
  I_SHOVEL: 113,
  W_SWORD: 114,
  S_SWORD: 115,
  I_SWORD: 116,
  PORK: 117,
  COOKED_PORK: 118,
  TORCH_ITEM: 119,
  BED: 120
};

export const BLOCKS = {
  [BLOCK.GRASS]: { name: 'Césped', sound: 'soft', hardness: 0.75, tool: 'shovel', drop: BLOCK.DIRT, tex: { top: 'grass_top', side: 'grass_side', bottom: 'dirt' } },
  [BLOCK.DIRT]: { name: 'Tierra', sound: 'soft', hardness: 0.75, tool: 'shovel', drop: BLOCK.DIRT, tex: { top: 'dirt', side: 'dirt', bottom: 'dirt' } },
  [BLOCK.STONE]: { name: 'Piedra', sound: 'stone', hardness: 5, tool: 'pick', needsTool: true, drop: BLOCK.STONE, tex: { top: 'stone', side: 'stone', bottom: 'stone' } },
  [BLOCK.WOOD]: { name: 'Madera', sound: 'wood', hardness: 3, tool: 'axe', drop: BLOCK.WOOD, tex: { top: 'log_top', side: 'log_side', bottom: 'log_top' } },
  [BLOCK.LEAVES]: { name: 'Hojas', sound: 'wood', hardness: 0.35, tool: null, drop: BLOCK.LEAVES, tex: { top: 'leaves', side: 'leaves', bottom: 'leaves' } },
  [BLOCK.WATER]: { name: 'Agua', sound: 'soft', hardness: 999, tool: null, drop: 0, tex: { top: 'water', side: 'water', bottom: 'water' } },
  [BLOCK.SAND]: { name: 'Arena', sound: 'sand', hardness: 0.7, tool: 'shovel', drop: BLOCK.SAND, tex: { top: 'sand', side: 'sand', bottom: 'sand' } },
  [BLOCK.PLANKS]: { name: 'Tablones', sound: 'wood', hardness: 3, tool: 'axe', drop: BLOCK.PLANKS, tex: { top: 'planks', side: 'planks', bottom: 'planks' } },
  [BLOCK.BEDROCK]: { name: 'Lecho', sound: 'stone', hardness: Infinity, tool: null, drop: 0, tex: { top: 'bedrock', side: 'bedrock', bottom: 'bedrock' } },
  [BLOCK.COAL_ORE]: { name: 'Carbón', sound: 'stone', hardness: 6, tool: 'pick', needsTool: true, drop: ITEM.COAL, tex: { top: 'coal_ore', side: 'coal_ore', bottom: 'coal_ore' } },
  [BLOCK.IRON_ORE]: { name: 'Hierro', sound: 'stone', hardness: 7, tool: 'pick', needsTool: true, drop: ITEM.RAW_IRON, tex: { top: 'iron_ore', side: 'iron_ore', bottom: 'iron_ore' } },
  [BLOCK.FURNACE]: { name: 'Horno', sound: 'stone', hardness: 5, tool: 'pick', needsTool: true, drop: BLOCK.FURNACE, tex: { top: 'stone', side: 'furnace', bottom: 'stone' } },
  [BLOCK.TORCH]: { name: 'Antorcha', sound: 'wood', hardness: 0.1, tool: null, drop: ITEM.TORCH_ITEM, tex: { top: 'torch', side: 'torch', bottom: 'torch' } },
  [BLOCK.GLOW]: { name: 'Pantalla', sound: 'stone', hardness: 2, tool: 'pick', needsTool: true, drop: BLOCK.GLOW, tex: { top: 'glow', side: 'glow', bottom: 'glow' } },
  [BLOCK.SNOW]: { name: 'Nieve', sound: 'soft', hardness: 0.6, tool: 'shovel', drop: BLOCK.SNOW, tex: { top: 'snow_top', side: 'snow_side', bottom: 'dirt' } },
  [BLOCK.TNT]: { name: 'TNT', sound: 'soft', hardness: 0.3, tool: null, drop: BLOCK.TNT, tex: { top: 'tnt_top', side: 'tnt_side', bottom: 'tnt_top' } },
  [BLOCK.GLASS]: { name: 'Vidrio', sound: 'stone', hardness: 0.4, tool: null, drop: 0, tex: { top: 'glass', side: 'glass', bottom: 'glass' } },
  [BLOCK.CACTUS]: { name: 'Cactus', sound: 'wood', hardness: 0.5, tool: null, drop: BLOCK.CACTUS, tex: { top: 'cactus', side: 'cactus', bottom: 'cactus' } },
  [BLOCK.WOOL]: { name: 'Lana', sound: 'soft', hardness: 0.8, tool: null, drop: BLOCK.WOOL, tex: { top: 'wool', side: 'wool', bottom: 'wool' } }
};

export const UNBREAKABLE = new Set([BLOCK.BEDROCK, BLOCK.WATER]);

export const TOOLS = {
  [ITEM.W_PICK]: { name: 'Pico madera', kind: 'pick', tier: 1, speed: 2, damage: 2, icon: '⛏️' },
  [ITEM.S_PICK]: { name: 'Pico piedra', kind: 'pick', tier: 2, speed: 4, damage: 3, icon: '⛏️' },
  [ITEM.I_PICK]: { name: 'Pico hierro', kind: 'pick', tier: 3, speed: 6, damage: 4, icon: '⛏️' },
  [ITEM.W_AXE]: { name: 'Hacha madera', kind: 'axe', tier: 1, speed: 2, damage: 3, icon: '🪓' },
  [ITEM.S_AXE]: { name: 'Hacha piedra', kind: 'axe', tier: 2, speed: 4, damage: 4, icon: '🪓' },
  [ITEM.I_AXE]: { name: 'Hacha hierro', kind: 'axe', tier: 3, speed: 6, damage: 5, icon: '🪓' },
  [ITEM.W_SHOVEL]: { name: 'Pala madera', kind: 'shovel', tier: 1, speed: 2, damage: 1, icon: '🥄' },
  [ITEM.S_SHOVEL]: { name: 'Pala piedra', kind: 'shovel', tier: 2, speed: 4, damage: 2, icon: '🥄' },
  [ITEM.I_SHOVEL]: { name: 'Pala hierro', kind: 'shovel', tier: 3, speed: 6, damage: 2, icon: '🥄' },
  [ITEM.W_SWORD]: { name: 'Espada madera', kind: 'sword', tier: 1, speed: 1, damage: 4, icon: '🗡️' },
  [ITEM.S_SWORD]: { name: 'Espada piedra', kind: 'sword', tier: 2, speed: 1, damage: 5, icon: '🗡️' },
  [ITEM.I_SWORD]: { name: 'Espada hierro', kind: 'sword', tier: 3, speed: 1, damage: 6, icon: '🗡️' }
};

export const FOOD = {
  [ITEM.PORK]: { name: 'Carne cruda', heal: 3, icon: '🥓' },
  [ITEM.COOKED_PORK]: { name: 'Carne asada', heal: 8, icon: '🍖' }
};

export const ITEM_INFO = {
  [ITEM.STICK]: { name: 'Palo', icon: '🪵' },
  [ITEM.COAL]: { name: 'Carbón', icon: '⚫' },
  [ITEM.RAW_IRON]: { name: 'Hierro crudo', icon: '🪨' },
  [ITEM.IRON_INGOT]: { name: 'Lingote', icon: '🔩' },
  [ITEM.TORCH_ITEM]: { name: 'Antorcha', icon: '🔥' },
  [ITEM.BED]: { name: 'Cama', icon: '🛏️' }
};

export function nameOf(id) {
  if (id < 100) return BLOCKS[id] ? BLOCKS[id].name : '?';
  return TOOLS[id] ? TOOLS[id].name : FOOD[id] ? FOOD[id].name : ITEM_INFO[id] ? ITEM_INFO[id].name : '?';
}

export function iconOf(id) {
  if (id >= 100) return TOOLS[id] ? TOOLS[id].icon : FOOD[id] ? FOOD[id].icon : ITEM_INFO[id] ? ITEM_INFO[id].icon : '❓';
  return null;
}

export function colorOf(id) {
  const colors = {
    [BLOCK.GRASS]: 0x6abe30, [BLOCK.DIRT]: 0x8b5a2b, [BLOCK.STONE]: 0x9a9a9a,
    [BLOCK.WOOD]: 0xa0522d, [BLOCK.LEAVES]: 0x3e8926, [BLOCK.WATER]: 0x3b6fd4,
    [BLOCK.SAND]: 0xe8d59a, [BLOCK.PLANKS]: 0xb08850, [BLOCK.BEDROCK]: 0x2b2b2b,
    [BLOCK.COAL_ORE]: 0x5a5a5a, [BLOCK.IRON_ORE]: 0xc49a72, [BLOCK.FURNACE]: 0x7a7a7a,
    [BLOCK.TORCH]: 0xffd700, [BLOCK.GLOW]: 0x00e5e5, [BLOCK.SNOW]: 0xf4f8fb,
    [BLOCK.TNT]: 0xc62828, [BLOCK.GLASS]: 0xd2f0fa, [BLOCK.CACTUS]: 0x2f7d32, [BLOCK.WOOL]: 0xe8e8e8
  };
  return colors[id] || 0xffffff;
}

export const FACE_SHADE = { top: 1.0, bottom: 0.55, north: 0.8, south: 0.8, east: 0.7, west: 0.7 };
