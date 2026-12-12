import { BLOCK, ITEM } from './blocks.js';

export const RECIPES = [
  { out: BLOCK.PLANKS, qty: 4, need: [[BLOCK.WOOD, 1]], label: 'Tablones' },
  { out: ITEM.STICK, qty: 4, need: [[BLOCK.PLANKS, 2]], label: 'Palos' },
  { out: ITEM.TORCH_ITEM, qty: 4, need: [[ITEM.STICK, 1], [ITEM.COAL, 1]], label: 'Antorchas' },
  { out: BLOCK.FURNACE, qty: 1, need: [[BLOCK.STONE, 8]], label: 'Horno' },
  { out: ITEM.W_PICK, qty: 1, need: [[BLOCK.PLANKS, 3], [ITEM.STICK, 2]], label: 'Pico madera' },
  { out: ITEM.W_AXE, qty: 1, need: [[BLOCK.PLANKS, 3], [ITEM.STICK, 2]], label: 'Hacha madera' },
  { out: ITEM.W_SHOVEL, qty: 1, need: [[BLOCK.PLANKS, 1], [ITEM.STICK, 2]], label: 'Pala madera' },
  { out: ITEM.W_SWORD, qty: 1, need: [[BLOCK.PLANKS, 2], [ITEM.STICK, 1]], label: 'Espada madera' },
  { out: ITEM.S_PICK, qty: 1, need: [[BLOCK.STONE, 3], [ITEM.STICK, 2]], label: 'Pico piedra' },
  { out: ITEM.S_AXE, qty: 1, need: [[BLOCK.STONE, 3], [ITEM.STICK, 2]], label: 'Hacha piedra' },
  { out: ITEM.S_SHOVEL, qty: 1, need: [[BLOCK.STONE, 1], [ITEM.STICK, 2]], label: 'Pala piedra' },
  { out: ITEM.S_SWORD, qty: 1, need: [[BLOCK.STONE, 2], [ITEM.STICK, 1]], label: 'Espada piedra' },
  { out: ITEM.I_PICK, qty: 1, need: [[ITEM.IRON_INGOT, 3], [ITEM.STICK, 2]], label: 'Pico hierro' },
  { out: ITEM.I_AXE, qty: 1, need: [[ITEM.IRON_INGOT, 3], [ITEM.STICK, 2]], label: 'Hacha hierro' },
  { out: ITEM.I_SHOVEL, qty: 1, need: [[ITEM.IRON_INGOT, 1], [ITEM.STICK, 2]], label: 'Pala hierro' },
  { out: ITEM.I_SWORD, qty: 1, need: [[ITEM.IRON_INGOT, 2], [ITEM.STICK, 1]], label: 'Espada hierro' },
  { out: BLOCK.TNT, qty: 1, need: [[BLOCK.SAND, 2], [ITEM.COAL, 2]], label: 'TNT' },
  { out: ITEM.BED, qty: 1, need: [[BLOCK.WOOL, 3], [BLOCK.PLANKS, 3]], label: 'Cama' },
  { out: BLOCK.GLOW, qty: 1, need: [[BLOCK.GLASS, 2], [ITEM.COAL, 1]], label: 'Pantalla' }
];

export const SMELTING = [
  { need: [ITEM.RAW_IRON, 1], fuel: [ITEM.COAL, 1], out: ITEM.IRON_INGOT, qty: 1, label: 'Lingote de hierro' },
  { need: [ITEM.PORK, 1], fuel: [ITEM.COAL, 1], out: ITEM.COOKED_PORK, qty: 1, label: 'Carne asada' },
  { need: [BLOCK.SAND, 1], fuel: [ITEM.COAL, 1], out: BLOCK.GLASS, qty: 1, label: 'Vidrio' }
];

export function canCraft(inv, r) {
  return r.need.every(([id, n]) => (inv[id] || 0) >= n);
}

export function doCraft(inv, r) {
  if (!canCraft(inv, r)) return false;
  r.need.forEach(([id, n]) => { inv[id] -= n; });
  inv[r.out] = (inv[r.out] || 0) + r.qty;
  return true;
}

export function canSmelt(inv, s) {
  return (inv[s.need[0]] || 0) >= s.need[1] && (inv[s.fuel[0]] || 0) >= s.fuel[1];
}

export function doSmelt(inv, s) {
  if (!canSmelt(inv, s)) return false;
  inv[s.need[0]] -= s.need[1];
  inv[s.fuel[0]] -= s.fuel[1];
  inv[s.out] = (inv[s.out] || 0) + s.qty;
  return true;
}
