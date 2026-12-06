import { BackdropId } from '../render/WebGL2Renderer';
import { SimulationEngine } from './SimulationEngine';
import { WORLD_HEIGHT, WORLD_WIDTH } from './WorldGrid';

export type PresetId =
  | 'empty_sandbox'
  | 'flat_lab'
  | 'alpine_dam'
  | 'geothermal_caldera'
  | 'chemistry_foundry'
  | 'electronics_lab'
  | 'glacial_quarry';

export interface NpcSpawnConfig {
  kaya: boolean;
  crawler: boolean;
  drone: boolean;
}

export const DEFAULT_NPC_CONFIG: NpcSpawnConfig = {
  kaya: false,
  crawler: false,
  drone: false,
};

export interface PresetMeta {
  id: PresetId;
  name: string;
  category: 'empty' | 'ready';
  subtitle: string;
  sunAngle: number;
  skyIntensity: number;
  ambientFloor: number;
  shadowDepth?: number;
  backdrop: BackdropId;
  bounceStrength?: number;
  bloomIntensity?: number;
}

export const PRESET_LIST: PresetMeta[] = [
  {
    id: 'alpine_dam',
    name: 'Alpine Watershed & Hydro Dam',
    category: 'ready',
    subtitle: 'Sunlit concrete dam, spillway turbine, minecart tunnel, and magma cavern below',
    sunAngle: 0.62,
    skyIntensity: 1.08,
    ambientFloor: 0.24,
    shadowDepth: 0.48,
    backdrop: 'alpine_golden',
    bounceStrength: 0.58,
    bloomIntensity: 0.48,
  },
  {
    id: 'empty_sandbox',
    name: 'Empty Sandbox (Open Void)',
    category: 'empty',
    subtitle: 'Completely blank 896×512 physics grid ready for freeform building',
    sunAngle: 0.90,
    skyIntensity: 0.98,
    ambientFloor: 0.26,
    shadowDepth: 0.42,
    backdrop: 'lab_grid',
  },
  {
    id: 'flat_lab',
    name: 'Flat Lab Floor (Testbed)',
    category: 'empty',
    subtitle: 'Clean flat granite & soil horizon floor for experiments and Asset Forge tests',
    sunAngle: 0.96,
    skyIntensity: 1.02,
    ambientFloor: 0.26,
    shadowDepth: 0.44,
    backdrop: 'overcast_highland',
  },
  {
    id: 'geothermal_caldera',
    name: 'Geothermal Caldera & Aquifer',
    category: 'ready',
    subtitle: 'Pressurized magma vents beneath limestone strata and deep groundwater',
    sunAngle: 1.15,
    skyIntensity: 0.65,
    ambientFloor: 0.19,
    shadowDepth: 0.60,
    backdrop: 'deep_cavern',
  },
  {
    id: 'chemistry_foundry',
    name: 'Chemistry & Metallurgy Foundry',
    category: 'ready',
    subtitle: 'Firebrick blast furnace, thermite crucible, acid glass vats, and propane canisters',
    sunAngle: 0.95,
    skyIntensity: 0.85,
    ambientFloor: 0.24,
    shadowDepth: 0.48,
    backdrop: 'lab_grid',
  },
  {
    id: 'electronics_lab',
    name: 'High-Voltage & Electrolysis Lab',
    category: 'ready',
    subtitle: 'Live DC circuits, LEDs, thermistors, spark gap, and saltwater electrolysis',
    sunAngle: 1.85,
    skyIntensity: 0.35,
    ambientFloor: 0.17,
    shadowDepth: 0.60,
    backdrop: 'night_observatory',
  },
  {
    id: 'glacial_quarry',
    name: 'Glacial Canyon & Ore Quarry',
    category: 'ready',
    subtitle: 'Alpine ice glacier shelf, iron/copper/coal quarry terraces, and geothermal pocket',
    sunAngle: 0.72,
    skyIntensity: 1.06,
    ambientFloor: 0.25,
    shadowDepth: 0.46,
    backdrop: 'overcast_highland',
  },
];

const sx = (v: number): number => Math.round((v / 512) * WORLD_WIDTH);
const sy = (v: number): number => Math.round((v / 320) * WORLD_HEIGHT);

function hashNoise(x: number, seed = 1337): number {
  const n = Math.sin(x * 12.9898 + seed * 78.233) * 43758.5453;
  return n - Math.floor(n);
}

function fbm1D(x: number, seed = 42): number {
  let val = 0;
  let amp = 0.5;
  let freq = 0.011;
  for (let o = 0; o < 4; o++) {
    const xi = Math.floor(x * freq);
    const xf = x * freq - xi;
    const t = xf * xf * (3 - 2 * xf);
    const v0 = hashNoise(xi, seed + o * 19);
    const v1 = hashNoise(xi + 1, seed + o * 19);
    val += (v0 * (1 - t) + v1 * t) * amp;
    freq *= 2.05;
    amp *= 0.5;
  }
  return val;
}

function fillRect(
  sim: SimulationEngine,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  key: string,
  tempOverride?: number
): void {
  const id = sim.registry.getId(key);
  const cx0 = Math.max(0, Math.round(x0));
  const cy0 = Math.max(0, Math.round(y0));
  const cx1 = Math.min(WORLD_WIDTH - 1, Math.round(x1));
  const cy1 = Math.min(WORLD_HEIGHT - 1, Math.round(y1));
  for (let y = cy0; y <= cy1; y++) {
    for (let x = cx0; x <= cx1; x++) {
      sim.grid.setCell(x, y, id, tempOverride);
    }
  }
}

function fillCircle(
  sim: SimulationEngine,
  cx: number,
  cy: number,
  r: number,
  key: string,
  tempOverride?: number
): void {
  const id = sim.registry.getId(key);
  const ri = Math.ceil(r);
  const rSq = r * r;
  for (let dy = -ri; dy <= ri; dy++) {
    const y = Math.round(cy + dy);
    if (y < 0 || y >= WORLD_HEIGHT) continue;
    for (let dx = -ri; dx <= ri; dx++) {
      if (dx * dx + dy * dy > rSq) continue;
      const x = Math.round(cx + dx);
      if (x < 0 || x >= WORLD_WIDTH) continue;
      sim.grid.setCell(x, y, id, tempOverride);
    }
  }
}

function drawPineTree(sim: SimulationEngine, baseX: number, baseY: number, height: number): void {
  const trunkH = Math.max(8, Math.round(height * 0.42));
  fillRect(sim, baseX - 2, baseY - trunkH, baseX + 2, baseY, 'pine_wood');
  const leafId = sim.registry.getId('leaf');
  const tiers = 4;
  for (let t = 0; t < tiers; t++) {
    const ty = baseY - trunkH + 3 - t * Math.round(height * 0.16);
    const halfW = Math.max(3, Math.round((tiers - t) * 3.4 + 2));
    for (let row = 0; row <= halfW; row++) {
      const span = halfW - row;
      for (let dx = -span; dx <= span; dx++) {
        const px = baseX + dx;
        const py = ty - row;
        if (px >= 0 && px < WORLD_WIDTH && py >= 0 && py < WORLD_HEIGHT) {
          if (sim.grid.matId[py * WORLD_WIDTH + px] === 0) {
            sim.grid.setCell(px, py, leafId);
          }
        }
      }
    }
  }
}

function spawnOakCrate(sim: SimulationEngine, x: number, y: number, size = 16): void {
  const woodId = sim.registry.getId('oak_wood');
  const ironId = sim.registry.getId('iron');
  const data = new Uint16Array(size * size);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const corner = (px < 2 || px >= size - 2) && (py < 2 || py >= size - 2);
      const border = px === 0 || px === size - 1 || py === 0 || py === size - 1;
      const diag = Math.abs(px - py) <= 1;
      data[py * size + px] = corner ? ironId : border || diag ? woodId : woodId;
    }
  }
  sim.rigidBodies.addBody('Oak Supply Crate', size, size, data, x, y, sim.registry);
}

function spawnMinecart(sim: SimulationEngine, x: number, y: number): void {
  const w = 18;
  const h = 11;
  const ironId = sim.registry.getId('iron');
  const steelId = sim.registry.getId('steel');
  const woodId = sim.registry.getId('oak_wood');
  const coalId = sim.registry.getId('coal');
  const data = new Uint16Array(w * h);
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      if (py >= 2 && py <= 7) {
        if (px === 0 || px === w - 1 || py === 7 || px === 1 || px === w - 2) {
          data[py * w + px] = px === 0 || px === w - 1 ? woodId : ironId;
        } else if (py >= 3 && py <= 6 && px >= 3 && px <= w - 4) {
          data[py * w + px] = py === 3 ? coalId : ironId;
        }
      } else if (py === 1 && px >= 4 && px <= w - 5) {
        data[py * w + px] = coalId;
      } else if (py >= 8 && ((px >= 2 && px <= 5) || (px >= w - 6 && px <= w - 3))) {
        data[py * w + px] = py === 9 && (px === 3 || px === w - 5) ? steelId : ironId;
      }
    }
  }
  sim.rigidBodies.addBody('Iron Minecart', w, h, data, x, y, sim.registry);
}

function spawnPropaneCanister(sim: SimulationEngine, x: number, y: number): void {
  const w = 10;
  const h = 16;
  const steelId = sim.registry.getId('steel');
  const brassId = sim.registry.getId('brass');
  const propaneId = sim.registry.getId('propane');
  const data = new Uint16Array(w * h);
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      if (py <= 1) {
        if (px >= 3 && px <= 6) data[py * w + px] = brassId;
      } else if (py === 2 || py === h - 1 || px === 0 || px === w - 1) {
        data[py * w + px] = steelId;
      } else {
        data[py * w + px] = propaneId;
      }
    }
  }
  sim.rigidBodies.addBody('Propane Cylinder', w, h, data, x, y, sim.registry);
}

export function applyNpcConfig(
  sim: SimulationEngine,
  id: PresetId,
  npcConfig: NpcSpawnConfig
): void {
  sim.rigs.clear(sim.grid);
  if (!npcConfig.kaya && !npcConfig.crawler && !npcConfig.drone) return;

  if (id === 'alpine_dam') {
    if (npcConfig.kaya) sim.rigs.spawnEntity('kaya', sx(72), sy(134), true);
    if (npcConfig.crawler) sim.rigs.spawnEntity('crawler', sx(356), sy(270), true);
    if (npcConfig.drone) sim.rigs.spawnEntity('drone', sx(208), sy(86), true);
  } else if (id === 'electronics_lab') {
    if (npcConfig.kaya) sim.rigs.spawnEntity('kaya', sx(105), sy(256), true);
    if (npcConfig.crawler) sim.rigs.spawnEntity('crawler', sx(360), sy(256), true);
    if (npcConfig.drone) sim.rigs.spawnEntity('drone', sx(256), sy(110), true);
  } else if (id === 'chemistry_foundry') {
    if (npcConfig.kaya) sim.rigs.spawnEntity('kaya', sx(24), sy(250), true);
    if (npcConfig.crawler) sim.rigs.spawnEntity('crawler', sx(292), sy(250), true);
    if (npcConfig.drone) sim.rigs.spawnEntity('drone', sx(256), sy(120), true);
  } else if (id === 'glacial_quarry') {
    if (npcConfig.kaya) sim.rigs.spawnEntity('kaya', sx(285), sy(168), true);
    if (npcConfig.crawler) sim.rigs.spawnEntity('crawler', sx(365), sy(185), true);
    if (npcConfig.drone) sim.rigs.spawnEntity('drone', sx(220), sy(100), true);
  } else {
    const groundY = id === 'empty_sandbox' ? WORLD_HEIGHT - 40 : WORLD_HEIGHT - 64;
    if (npcConfig.kaya) sim.rigs.spawnEntity('kaya', Math.round(WORLD_WIDTH * 0.42), groundY, true);
    if (npcConfig.crawler) sim.rigs.spawnEntity('crawler', Math.round(WORLD_WIDTH * 0.58), groundY, true);
    if (npcConfig.drone) sim.rigs.spawnEntity('drone', Math.round(WORLD_WIDTH * 0.5), Math.round(WORLD_HEIGHT * 0.35), true);
  }
}

export function loadPreset(
  sim: SimulationEngine,
  id: PresetId,
  npcConfig: NpcSpawnConfig = DEFAULT_NPC_CONFIG
): PresetMeta {
  sim.clearAll();
  const meta = PRESET_LIST.find((p) => p.id === id) ?? PRESET_LIST[0];

  if (id === 'empty_sandbox') {
    applyNpcConfig(sim, id, npcConfig);
    sim.grid.markAllDirty();
    return meta;
  }

  // Bedrock base floor across non-empty scenes
  fillRect(sim, 0, WORLD_HEIGHT - 8, WORLD_WIDTH - 1, WORLD_HEIGHT - 1, 'bedrock');

  if (id === 'flat_lab') {
    fillRect(sim, 0, WORLD_HEIGHT - 48, WORLD_WIDTH - 1, WORLD_HEIGHT - 9, 'granite');
    fillRect(sim, 0, WORLD_HEIGHT - 54, WORLD_WIDTH - 1, WORLD_HEIGHT - 49, 'soil');
    fillRect(sim, 0, WORLD_HEIGHT - 55, WORLD_WIDTH - 1, WORLD_HEIGHT - 55, 'grass');
  } else if (id === 'alpine_dam') {
    // 1. Stratified alpine topography across 896x512 + concrete hydro dam + underground caverns
    for (let x = 0; x < WORLD_WIDTH; x++) {
      const n = fbm1D(x, 101);
      let surfaceY = sy(146) + (n - 0.5) * 44;
      if (x > sx(130) && x < sx(245)) surfaceY = sy(166) + (n - 0.5) * 16;
      if (x >= sx(245) && x < sx(286)) surfaceY = sy(122);
      if (x >= sx(286)) surfaceY = sy(136) + (n - 0.5) * 22;

      for (let y = Math.round(surfaceY); y < WORLD_HEIGHT - 8; y++) {
        const depth = y - surfaceY;
        let mat = 'granite';
        if (depth < 6 && x < sx(240)) mat = 'soil';
        else if (depth < 22 && x > sx(120) && x < sx(250)) mat = 'sand';
        else if (y > sy(200) + Math.round((n - 0.5) * 30)) mat = 'basalt';
        else if (depth > 28 && n > 0.55) mat = 'stone';
        sim.grid.setCellByKey(x, y, mat);
      }
      if (x < sx(126) && Math.round(surfaceY) > 12) {
        sim.grid.setCellByKey(x, Math.round(surfaceY) - 1, 'grass');
      }
    }

    // 2. Subterranean geothermal dome & miner bunker caverns
    fillCircle(sim, sx(145), sy(256), sx(44), 'air');
    fillCircle(sim, sx(185), sy(252), sx(34), 'air');
    fillCircle(sim, sx(112), sy(260), sx(26), 'air');
    fillCircle(sim, sx(365), sy(248), sx(42), 'air');
    fillCircle(sim, sx(408), sy(252), sx(32), 'air');
    fillRect(sim, sx(210), sy(252), sx(330), sy(272), 'air');

    // Geothermal magma pool + vents inside left cavern
    fillCircle(sim, sx(146), sy(274), sx(24), 'magma', 1420);
    fillRect(sim, sx(118), sy(274), sx(178), sy(294), 'magma', 1420);
    fillRect(sim, sx(138), sy(294), sx(152), sy(298), 'magma_vent', 1450);
    fillRect(sim, sx(168), sy(290), sx(174), sy(294), 'magma_vent', 1450);
    for (let x = sx(114); x <= sx(182); x++) {
      for (let y = sy(264); y <= sy(298); y++) {
        const m = sim.grid.matId[y * WORLD_WIDTH + x];
        if (m === sim.registry.getId('basalt')) sim.grid.temp[y * WORLD_WIDTH + x] = 780;
      }
    }
    fillRect(sim, sx(134), sy(266), sx(160), sy(270), 'fire', 1100);

    // Timber bunker framing + battery + hanging lamp_copper + tungsten filament
    fillRect(sim, sx(342), sy(218), sx(345), sy(282), 'oak_wood');
    fillRect(sim, sx(425), sy(218), sx(428), sy(282), 'oak_wood');
    fillRect(sim, sx(340), sy(215), sx(430), sy(218), 'oak_wood');
    fillRect(sim, sx(368), sy(212), sx(376), sy(215), 'battery');
    fillRect(sim, sx(376), sy(214), sx(385), sy(218), 'copper_wire');
    fillRect(sim, sx(382), sy(215), sx(385), sy(224), 'copper_wire');
    fillRect(sim, sx(380), sy(224), sx(387), sy(227), 'lamp_copper');
    fillRect(sim, sx(381), sy(227), sx(386), sy(229), 'tungsten_filament');

    // 3. Concrete Hydro Dam + Alpine Spring + Spillway Turbine + Solar Array
    fillRect(sim, sx(248), sy(102), sx(276), sy(182), 'concrete');
    fillRect(sim, sx(262), sy(182), sx(286), sy(198), 'concrete');
    fillRect(sim, sx(494), sy(102), sx(502), sy(105), 'water_source');
    fillRect(sim, sx(135), sy(151), sx(137), sy(154), 'drain_grate');

    fillRect(sim, sx(244), sy(122), sx(247), sy(126), 'wind_turbine');
    fillRect(sim, sx(247), sy(123), sx(256), sy(124), 'insulated_wire');
    fillRect(sim, sx(255), sy(102), sx(256), sy(123), 'insulated_wire');
    fillRect(sim, sx(254), sy(98), sx(257), sy(101), 'cyan_led');

    fillRect(sim, sx(264), sy(100), sx(274), sy(101), 'solar_cell');
    fillRect(sim, sx(261), sy(101), sx(264), sy(101), 'insulated_wire');
    fillRect(sim, sx(259), sy(98), sx(261), sy(101), 'lamp_copper');

    fillRect(sim, sx(277), sy(110), WORLD_WIDTH - 2, sy(138), 'water');
    fillRect(sim, sx(136), sy(150), sx(247), sy(172), 'water');
    fillRect(sim, sx(246), sy(106), sx(247), sy(148), 'water');

    // 4. Pine forest on left watershed hill
    drawPineTree(sim, sx(34), sy(142), 54);
    drawPineTree(sim, sx(60), sy(146), 46);
    drawPineTree(sim, sx(90), sy(140), 62);

    // 5. Destructible Rigid Bodies (Crates & Minecart)
    spawnOakCrate(sim, sx(116), sy(132), 18);
    spawnOakCrate(sim, sx(225), sy(136), 16);
    spawnMinecart(sim, sx(386), sy(272));
  } else if (id === 'geothermal_caldera') {
    for (let x = 0; x < WORLD_WIDTH; x++) {
      const n = fbm1D(x, 202);
      const topY = sy(104) + Math.sin(x * 0.015) * 28 + (n - 0.5) * 32;
      for (let y = Math.round(topY); y < WORLD_HEIGHT - 8; y++) {
        const mat = y < sy(170) ? 'limestone' : 'basalt';
        sim.grid.setCellByKey(x, y, mat);
      }
    }
    fillCircle(sim, sx(256), sy(142), sx(54), 'air');
    fillRect(sim, sx(165), sy(136), sx(347), sy(168), 'water');
    fillCircle(sim, sx(256), sy(248), sx(64), 'air');
    fillRect(sim, sx(160), sy(248), sx(352), sy(296), 'magma', 1350);
    fillRect(sim, sx(236), sy(294), sx(276), sy(300), 'magma_vent', 1450);
    fillCircle(sim, sx(140), sy(122), 16, 'sulfur');
    fillCircle(sim, sx(372), sy(122), 16, 'sulfur');
    fillRect(sim, sx(142), sy(102), sx(145), sy(114), 'fire', 850);
  } else if (id === 'chemistry_foundry') {
    fillRect(sim, 0, sy(268), WORLD_WIDTH - 1, WORLD_HEIGHT - 9, 'concrete');
    fillRect(sim, sx(46), sy(170), sx(56), sy(267), 'firebrick');
    fillRect(sim, sx(136), sy(170), sx(146), sy(267), 'firebrick');
    fillRect(sim, sx(46), sy(258), sx(146), sy(267), 'firebrick');
    fillRect(sim, sx(58), sy(228), sx(134), sy(257), 'coal');
    fillRect(sim, sx(64), sy(214), sx(128), sy(226), 'iron');
    fillRect(sim, sx(70), sy(202), sx(122), sy(212), 'sand');
    fillRect(sim, sx(88), sy(242), sx(104), sy(250), 'fire', 1100);

    fillRect(sim, sx(190), sy(196), sx(194), sy(267), 'glass');
    fillRect(sim, sx(266), sy(196), sx(270), sy(267), 'glass');
    fillRect(sim, sx(190), sy(263), sx(270), sy(267), 'glass');
    fillRect(sim, sx(196), sy(222), sx(264), sy(262), 'hcl');
    fillRect(sim, sx(212), sy(200), sx(248), sy(218), 'limestone');

    fillRect(sim, sx(310), sy(210), sx(315), sy(267), 'firebrick');
    fillRect(sim, sx(375), sy(210), sx(380), sy(267), 'firebrick');
    fillRect(sim, sx(310), sy(262), sx(380), sy(267), 'firebrick');
    fillRect(sim, sx(318), sy(232), sx(372), sy(261), 'thermite');
    fillRect(sim, sx(338), sy(224), sx(352), sy(231), 'magnesium');

    fillRect(sim, sx(412), sy(196), sx(416), sy(267), 'glass');
    fillRect(sim, sx(480), sy(196), sx(484), sy(267), 'glass');
    fillRect(sim, sx(418), sy(228), sx(478), sy(266), 'water');
    spawnPropaneCanister(sim, sx(168), sy(245));
    spawnOakCrate(sim, sx(290), sy(245), 18);
  } else if (id === 'electronics_lab') {
    fillRect(sim, 0, sy(276), WORLD_WIDTH - 1, WORLD_HEIGHT - 9, 'basalt');
    fillRect(sim, sx(48), sy(118), sx(66), sy(134), 'battery');
    fillRect(sim, sx(66), sy(124), sx(240), sy(127), 'copper_wire');
    fillRect(sim, sx(110), sy(124), sx(118), sy(132), 'amber_led');
    fillRect(sim, sx(152), sy(124), sx(160), sy(132), 'cyan_led');
    fillRect(sim, sx(194), sy(124), sx(202), sy(132), 'red_led');
    fillRect(sim, sx(236), sy(120), sx(248), sy(134), 'tungsten_filament');

    fillRect(sim, sx(64), sy(196), sx(80), sy(210), 'battery');
    fillRect(sim, sx(80), sy(202), sx(178), sy(205), 'copper_wire');
    fillRect(sim, sx(174), sy(180), sx(178), sy(250), 'graphite');
    fillRect(sim, sx(168), sy(176), sx(172), sy(258), 'glass');
    fillRect(sim, sx(260), sy(176), sx(264), sy(258), 'glass');
    fillRect(sim, sx(168), sy(254), sx(264), sy(258), 'glass');
    fillRect(sim, sx(179), sy(202), sx(258), sy(253), 'saltwater');

    fillRect(sim, sx(326), sy(188), sx(342), sy(202), 'battery');
    fillRect(sim, sx(342), sy(194), sx(410), sy(197), 'copper_wire');
    fillRect(sim, sx(410), sy(190), sx(420), sy(200), 'spark_emitter');
    fillRect(sim, sx(380), sy(197), sx(392), sy(208), 'heater_coil');
  } else if (id === 'glacial_quarry') {
    // High glacier canyon + frozen basin + terraced mineral ore quarry + geothermal seam
    for (let x = 0; x < WORLD_WIDTH; x++) {
      const n = fbm1D(x, 307);
      let topY = 230 + (n - 0.5) * 36;
      if (x < 290) topY = 178 + (n - 0.5) * 24;
      else if (x < 460) topY = 278 + (n - 0.5) * 18;
      else if (x < 680) topY = 290 + (n - 0.5) * 14;
      else topY = 240 + (n - 0.5) * 26;

      for (let y = Math.round(topY); y < WORLD_HEIGHT - 8; y++) {
        const depth = y - topY;
        let mat = 'limestone';
        if (x < 290 && depth < 34) mat = depth < 12 ? 'snow' : 'ice';
        else if (y > 370 + Math.round((n - 0.5) * 32)) mat = 'basalt';
        else if (depth > 22) mat = 'granite';
        sim.grid.setCellByKey(x, y, mat);
      }
    }
    // Meltwater glacial basin + floating ice blocks
    fillRect(sim, 294, 246, 456, 276, 'water', 2);
    fillRect(sim, 310, 243, 355, 248, 'ice', -6);
    fillRect(sim, 385, 242, 425, 248, 'ice', -6);

    // Rich mineral ore pockets on right quarry bench
    fillRect(sim, 510, 272, 558, 290, 'iron');
    fillRect(sim, 575, 276, 618, 290, 'copper');
    fillRect(sim, 632, 270, 670, 290, 'coal');
    fillCircle(sim, 755, 278, 16, 'quartz');
    spawnMinecart(sim, 535, 255);
    spawnOakCrate(sim, 650, 250, 16);

    // Subterranean volcanic magma chamber under quarry
    fillCircle(sim, 540, 415, 52, 'air');
    fillRect(sim, 470, 418, 610, 455, 'magma', 1380);
    fillRect(sim, 520, 452, 565, 460, 'magma_vent', 1450);
  }

  applyNpcConfig(sim, id, npcConfig);
  sim.grid.markAllDirty();
  return meta;
}
