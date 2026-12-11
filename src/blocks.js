export const B = {
  AIR: 0,
  GRASS: 1,
  TIERRA: 2,
  PIEDRA: 3,
  NIEVE: 4,
  ARENA: 5,
  MADERA: 6,
  HOJA: 7,
  MINERAL: 8,
  VIDRIO: 9,
  SILICIO: 10,
  COBRE: 11,
  ANTORCHA: 12,
  TNT: 13,
  MOTOR: 14,
  PANTALLA: 15,
  REPETIDOR: 16,
  CHIP: 17,
  SWITCH: 18
};

export const BLOCKS = {
  [B.GRASS]:     { name: 'Tierra',    color: 0x6abe30, solid: true,  drop: 'tierra' },
  [B.TIERRA]:    { name: 'Tierra',    color: 0x96683a, solid: true,  drop: 'tierra' },
  [B.PIEDRA]:    { name: 'Piedra',    color: 0x9aa0a8, solid: true,  drop: 'piedra' },
  [B.NIEVE]:     { name: 'Nieve',     color: 0xf6fcff, solid: true,  drop: 'nieve' },
  [B.ARENA]:     { name: 'Arena',     color: 0xeadfae, solid: true,  drop: 'arena' },
  [B.MADERA]:    { name: 'Madera',    color: 0xA0522D, solid: true,  drop: 'madera' },
  [B.HOJA]:      { name: 'Hoja',      color: 0x4a9e2f, solid: true,  drop: null },
  [B.MINERAL]:   { name: 'Mineral Cu', color: 0xB87333, solid: true, drop: 'mineral_cobre' },
  [B.VIDRIO]:    { name: 'Vidrio',    color: 0xbfeef5, solid: true,  drop: 'vidrio', transparent: true },
  [B.SILICIO]:   { name: 'Silicio',   color: 0x3c4a63, solid: true,  drop: 'silicio' },
  [B.COBRE]:     { name: 'Cobre',     color: 0xB87333, solid: true,  drop: 'cobre', component: 'copper' },
  [B.ANTORCHA]:  { name: 'Antorcha',  color: 0xffb347, solid: false, drop: 'antorcha', component: 'torch', scale: [0.28, 0.7, 0.28] },
  [B.TNT]:       { name: 'TNT',       color: 0xd23b2e, solid: true,  drop: 'tnt', component: 'tnt' },
  [B.MOTOR]:     { name: 'Motor',     color: 0x4F4F4F, solid: true,  drop: 'motor', component: 'motor' },
  [B.PANTALLA]:  { name: 'Pantalla',  color: 0x0b3f4a, solid: true,  drop: 'pantalla', component: 'screen', scale: [1, 0.25, 1] },
  [B.REPETIDOR]: { name: 'Repetidor', color: 0x7a5230, solid: true,  drop: 'repetidor', component: 'repeater', scale: [1, 0.3, 1] },
  [B.CHIP]:      { name: 'Microchip', color: 0x223344, solid: true,  drop: 'chip', component: 'chip', scale: [0.9, 0.2, 0.9] },
  [B.SWITCH]:    { name: 'Interruptor', color: 0x6b8f4a, solid: true, drop: 'interruptor', component: 'switch', scale: [1, 0.3, 1] }
};

export const ITEM_COLORS = {
  tierra: 0x96683a,
  piedra: 0x9aa0a8,
  madera: 0xA0522D,
  cobre: 0xB87333,
  vidrio: 0xbfeef5,
  silicio: 0x3c4a63,
  antorcha: 0xffb347,
  tnt: 0xd23b2e,
  motor: 0x4F4F4F,
  pantalla: 0x00bcd4,
  repetidor: 0x7a5230,
  chip: 0x223344,
  interruptor: 0x6b8f4a,
  cable: 0xB87333,
  mineral_cobre: 0x9c6527,
  arena: 0xeadfae,
  nieve: 0xf6fcff
};

export const ITEM_NAMES = {
  tierra: 'Tierra',
  piedra: 'Piedra',
  madera: 'Madera',
  cobre: 'Cobre',
  vidrio: 'Vidrio',
  silicio: 'Silicio',
  antorcha: 'Antorcha',
  tnt: 'TNT',
  motor: 'Motor',
  pantalla: 'Pantalla',
  repetidor: 'Repetidor',
  chip: 'Microchip',
  interruptor: 'Interruptor',
  cable: 'Cable',
  mineral_cobre: 'Min. Cobre',
  arena: 'Arena',
  nieve: 'Nieve'
};

export const HOTBAR_ITEMS = ['tierra', 'piedra', 'madera', 'cobre', 'vidrio', 'silicio', 'antorcha', 'tnt', 'motor'];
export const COMPONENT_ITEMS = ['repetidor', 'pantalla', 'chip', 'interruptor'];
export const INFINITE_ITEMS = ['antorcha', 'tnt', 'motor', 'pantalla', 'repetidor', 'chip', 'cable', 'interruptor'];

export const ITEM_TO_BLOCK = {
  tierra: B.TIERRA,
  piedra: B.PIEDRA,
  madera: B.MADERA,
  cobre: B.COBRE,
  vidrio: B.VIDRIO,
  silicio: B.SILICIO,
  antorcha: B.ANTORCHA,
  tnt: B.TNT,
  motor: B.MOTOR,
  pantalla: B.PANTALLA,
  repetidor: B.REPETIDOR,
  chip: B.CHIP,
  interruptor: B.SWITCH
};

export const RECIPES = {
  crisol: [
    { out: 'cobre', n: 1, in: { mineral_cobre: 1 }, label: 'Fundir mineral de cobre → 1 Cobre' },
    { out: 'vidrio', n: 1, in: { arena: 1 }, label: 'Fundir arena → 1 Vidrio' },
    { out: 'silicio', n: 1, in: { arena: 2 }, label: 'Refinar arena → 1 Silicio' }
  ],
  ensamblaje: [
    { out: 'chip', n: 1, in: { silicio: 1, cobre: 1, vidrio: 1 }, label: 'Silicio + Cobre + Vidrio → 1 Microchip' },
    { out: 'pantalla', n: 1, in: { vidrio: 2, cobre: 1 }, label: '2 Vidrio + Cobre → 1 Pantalla' }
  ],
  herramientas: [
    { out: 'cable', n: 2, in: { cobre: 1 }, label: '1 Cobre → 2 Cables' },
    { out: 'antorcha', n: 2, in: { cobre: 1, madera: 1 }, label: 'Cobre + Madera → 2 Antorchas' },
    { out: 'repetidor', n: 1, in: { cobre: 2, cable: 1 }, label: '2 Cobre + Cable → 1 Repetidor' },
    { out: 'tnt', n: 1, in: { arena: 4, cobre: 1 }, label: '4 Arena + Cobre → 1 TNT' },
    { out: 'motor', n: 1, in: { piedra: 4, cobre: 2, cable: 1 }, label: '4 Piedra + 2 Cobre + Cable → 1 Motor' }
  ]
};
