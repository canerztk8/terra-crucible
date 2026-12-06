import { SimulationEngine } from './SimulationEngine';
import { WORLD_HEIGHT, WORLD_WIDTH } from './WorldGrid';

export type PresetId =
  | 'alpine_dam'
  | 'geothermal_caldera'
  | 'chemistry_foundry'
  | 'electronics_lab'
  | 'clean_crucible';

export interface PresetMeta {
  id: PresetId;
  name: string;
  subtitle: string;
  sunAngle: number;
  skyIntensity: number;
  ambientFloor: number;
  bounceStrength?: number;
  bloomIntensity?: number;
}

export const PRESET_LIST: PresetMeta[] = [
  {
    id: 'alpine_dam',
    name: 'Alpine Watershed & Hydro Lab',
    subtitle: 'Sunlit concrete dam, spillway turbine, minecart tunnel, and magma cavern below',
    sunAngle: 0.36,
    skyIntensity: 1.05,
    ambientFloor: 0.045,
    bounceStrength: 0.52,
    bloomIntensity: 0.55,
  },
  {
    id: 'geothermal_caldera',
    name: 'Geothermal Caldera & Aquifer',
    subtitle: 'Pressurized magma vents beneath limestone strata and deep groundwater',
    sunAngle: 1.15,
    skyIntensity: 0.55,
    ambientFloor: 0.035,
  },
  {
    id: 'chemistry_foundry',
    name: 'Chemistry & Metallurgy Foundry',
    subtitle: 'Firebrick furnace, thermite crucible, acid test vats, and propane canisters',
    sunAngle: 0.95,
    skyIntensity: 0.65,
    ambientFloor: 0.045,
  },
  {
    id: 'electronics_lab',
    name: 'High-Voltage & Electrolysis Lab',
    subtitle: 'Live DC battery circuits, LEDs, thermistors, spark gap, and brine electrolysis',
    sunAngle: 1.85,
    skyIntensity: 0.25,
    ambientFloor: 0.03,
  },
  {
    id: 'clean_crucible',
    name: 'Clean Scientific Crucible',
    subtitle: 'Open basalt test chamber ready for freeform elements and studio imports',
    sunAngle: 0.85,
    skyIntensity: 0.85,
    ambientFloor: 0.06,
  },
];

function hashNoise(x: number, seed = 1337): number {
  let n = Math.sin(x * 12.9898 + seed * 78.233) * 43758.5453;
  return n - Math.floor(n);
}

function fbm1D(x: number, seed = 42): number {
  let val = 0;
  let amp = 0.5;
  let freq = 0.015;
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
  const trunkH = Math.max(6, Math.round(height * 0.42));
  fillRect(sim, baseX - 1, baseY - trunkH, baseX + 1, baseY, 'pine_wood');
  const leafId = sim.registry.getId('leaf');
  const tiers = 4;
  for (let t = 0; t < tiers; t++) {
    const ty = baseY - trunkH + 2 - t * Math.round(height * 0.16);
    const halfW = Math.max(2, Math.round((tiers - t) * 2.6 + 1));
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

function spawnOakCrate(sim: SimulationEngine, x: number, y: number, size = 14): void {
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
  const w = 16;
  const h = 10;
  const ironId = sim.registry.getId('iron');
  const steelId = sim.registry.getId('steel');
  const woodId = sim.registry.getId('oak_wood');
  const coalId = sim.registry.getId('coal');
  const data = new Uint16Array(w * h);
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      // Hopper walls & riveted body
      if (py >= 2 && py <= 6) {
        if (px === 0 || px === w - 1 || py === 6 || px === 1 || px === w - 2) {
          data[py * w + px] = px === 0 || px === w - 1 ? woodId : ironId;
        } else if (py >= 3 && py <= 5 && px >= 3 && px <= w - 4) {
          data[py * w + px] = py === 3 ? coalId : ironId;
        }
      } else if (py === 1 && px >= 4 && px <= w - 5) {
        data[py * w + px] = coalId;
      } else if (py >= 7 && ((px >= 2 && px <= 4) || (px >= w - 5 && px <= w - 3))) {
        data[py * w + px] = py === 8 && (px === 3 || px === w - 4) ? steelId : ironId;
      }
    }
  }
  sim.rigidBodies.addBody('Iron Minecart', w, h, data, x, y, sim.registry);
}

function spawnPropaneCanister(sim: SimulationEngine, x: number, y: number): void {
  const w = 9;
  const h = 14;
  const steelId = sim.registry.getId('steel');
  const brassId = sim.registry.getId('brass');
  const propaneId = sim.registry.getId('propane');
  const data = new Uint16Array(w * h);
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      if (py <= 1) {
        if (px >= 3 && px <= 5) data[py * w + px] = brassId;
      } else if (py === 2 || py === h - 1 || px === 0 || px === w - 1) {
        data[py * w + px] = steelId;
      } else {
        data[py * w + px] = propaneId;
      }
    }
  }
  sim.rigidBodies.addBody('Propane Cylinder', w, h, data, x, y, sim.registry);
}

export function loadPreset(sim: SimulationEngine, id: PresetId): PresetMeta {
  sim.clearAll();
  const meta = PRESET_LIST.find((p) => p.id === id) ?? PRESET_LIST[0];

  // Bedrock floor across all scenes
  fillRect(sim, 0, WORLD_HEIGHT - 6, WORLD_WIDTH - 1, WORLD_HEIGHT - 1, 'bedrock');

  if (id === 'alpine_dam') {
    // 1. Stratified alpine topography + concrete hydro dam + deep underground caverns
    for (let x = 0; x < WORLD_WIDTH; x++) {
      const n = fbm1D(x, 101);
      // Terrain drops in center-left for riverbed basin, rises to reservoir plateau on right
      let surfaceY = 146 + (n - 0.5) * 28;
      if (x > 130 && x < 245) surfaceY = 166 + (n - 0.5) * 10; // lake basin
      if (x >= 245 && x < 286) surfaceY = 122; // dam terrace
      if (x >= 286) surfaceY = 136 + (n - 0.5) * 14; // upper right reservoir bed

      for (let y = Math.round(surfaceY); y < WORLD_HEIGHT - 6; y++) {
        const depth = y - surfaceY;
        let mat = 'granite';
        if (depth < 4 && x < 240) mat = 'soil';
        else if (depth < 14 && x > 120 && x < 250) mat = 'sand';
        else if (y > 200 + Math.round((n - 0.5) * 20)) mat = 'basalt';
        else if (depth > 18 && n > 0.55) mat = 'stone';
        sim.grid.setCellByKey(x, y, mat);
      }
      // Grass on top of exposed soil
      if (x < 126 && Math.round(surfaceY) > 10) {
        sim.grid.setCellByKey(x, Math.round(surfaceY) - 1, 'grass');
      }
    }

    // 2. Carve deep subterranean geothermal & miner bunker caverns
    fillCircle(sim, 145, 256, 44, 'air');
    fillCircle(sim, 185, 252, 34, 'air');
    fillCircle(sim, 112, 260, 26, 'air');
    fillCircle(sim, 365, 248, 42, 'air');
    fillCircle(sim, 408, 252, 32, 'air');
    // Connect caverns with low tunnel
    fillRect(sim, 210, 252, 330, 272, 'air');

    // Molten magma pool inside left basalt cavern + active geothermal magma_vent veins
    fillCircle(sim, 146, 274, 24, 'magma', 1420);
    fillRect(sim, 118, 274, 178, 294, 'magma', 1420);
    fillRect(sim, 138, 294, 152, 298, 'magma_vent', 1450);
    fillRect(sim, 168, 290, 174, 294, 'magma_vent', 1450);
    for (let x = 114; x <= 182; x++) {
      for (let y = 264; y <= 298; y++) {
        const m = sim.grid.matId[y * WORLD_WIDTH + x];
        if (m === sim.registry.getId('basalt')) sim.grid.temp[y * WORLD_WIDTH + x] = 780;
      }
    }
    fillRect(sim, 134, 266, 160, 270, 'fire', 1100);

    // Timber bunker framing + battery + hanging lamp_copper + tungsten filament
    fillRect(sim, 342, 218, 345, 282, 'oak_wood');
    fillRect(sim, 425, 218, 428, 282, 'oak_wood');
    fillRect(sim, 340, 215, 430, 218, 'oak_wood');
    fillRect(sim, 382, 218, 385, 223, 'copper_wire');
    fillRect(sim, 380, 224, 387, 227, 'lamp_copper');
    fillRect(sim, 381, 227, 386, 229, 'tungsten_filament');
    fillRect(sim, 368, 212, 376, 215, 'battery');
    fillRect(sim, 376, 214, 385, 217, 'copper_wire');

    // 3. Concrete Hydro Dam + Alpine Spring Source + Spillway Turbine + Crest Solar Beacon
    fillRect(sim, 248, 102, 276, 182, 'concrete');
    fillRect(sim, 262, 182, 286, 198, 'concrete');
    // Continuous alpine spring feeding upper reservoir & overflow drain at lower river lip
    fillRect(sim, 494, 102, 502, 105, 'water_source');
    fillRect(sim, 135, 151, 137, 154, 'drain_grate');
    // Spillway hydro turbine wired into dam crest cyan beacon
    fillRect(sim, 244, 122, 247, 126, 'wind_turbine');
    fillRect(sim, 248, 123, 256, 124, 'insulated_wire');
    fillRect(sim, 255, 102, 256, 123, 'insulated_wire');
    fillRect(sim, 254, 98, 257, 101, 'cyan_led');
    // Unoccluded dam crest solar array wired to amber crest lantern
    fillRect(sim, 264, 100, 274, 101, 'solar_cell');
    fillRect(sim, 261, 101, 264, 101, 'insulated_wire');
    fillRect(sim, 259, 98, 261, 101, 'lamp_copper');
    // Upper reservoir water held behind dam
    fillRect(sim, 277, 110, WORLD_WIDTH - 2, 138, 'water');
    // Lower river lagoon
    fillRect(sim, 136, 150, 247, 172, 'water');
    // Gentle spillway trickle
    fillRect(sim, 246, 106, 247, 148, 'water');

    // 4. Pine forest on left watershed hill
    drawPineTree(sim, 34, 142, 34);
    drawPineTree(sim, 58, 146, 28);
    drawPineTree(sim, 88, 140, 38);

    // 5. Destructible Rigid Bodies (Crates & Minecart) & Articulated Pixel Entities
    spawnOakCrate(sim, 116, 132, 14);
    spawnOakCrate(sim, 225, 136, 12);
    spawnMinecart(sim, 386, 272);
    sim.rigs.spawnEntity('kaya', 72, 136, true);
    sim.rigs.spawnEntity('crawler', 356, 272, true);
    sim.rigs.spawnEntity('drone', 208, 88, true);
  } else if (id === 'geothermal_caldera') {
    for (let x = 0; x < WORLD_WIDTH; x++) {
      const n = fbm1D(x, 202);
      const topY = 104 + Math.sin(x * 0.025) * 18 + (n - 0.5) * 20;
      for (let y = Math.round(topY); y < WORLD_HEIGHT - 6; y++) {
        const mat = y < 170 ? 'limestone' : 'basalt';
        sim.grid.setCellByKey(x, y, mat);
      }
    }
    // Limestone aquifer pocket above thin caprock
    fillCircle(sim, 256, 142, 48, 'air');
    fillRect(sim, 170, 136, 342, 168, 'water');
    // Deep magma chamber directly underneath thin basalt/limestone bridge
    fillCircle(sim, 256, 248, 56, 'air');
    fillRect(sim, 165, 248, 347, 294, 'magma', 1350);
    // Sulfur vents on flanks
    fillCircle(sim, 140, 122, 10, 'sulfur');
    fillCircle(sim, 372, 122, 10, 'sulfur');
    fillRect(sim, 142, 102, 145, 114, 'fire', 850);
  } else if (id === 'chemistry_foundry') {
    // Ground floor
    fillRect(sim, 0, 268, WORLD_WIDTH - 1, WORLD_HEIGHT - 7, 'concrete');
    // Left: Firebrick Blast Furnace with coal + iron + sand
    fillRect(sim, 46, 170, 56, 267, 'firebrick');
    fillRect(sim, 136, 170, 146, 267, 'firebrick');
    fillRect(sim, 46, 258, 146, 267, 'firebrick');
    fillRect(sim, 58, 228, 134, 257, 'coal');
    fillRect(sim, 64, 214, 128, 226, 'iron');
    fillRect(sim, 70, 202, 122, 212, 'sand');
    fillRect(sim, 88, 242, 104, 250, 'fire', 1100);
    // Center: Glass Acid & Alkali Vats
    fillRect(sim, 190, 196, 194, 267, 'glass');
    fillRect(sim, 266, 196, 270, 267, 'glass');
    fillRect(sim, 190, 263, 270, 267, 'glass');
    fillRect(sim, 196, 222, 264, 262, 'hcl');
    fillRect(sim, 212, 200, 248, 218, 'limestone');
    // Right: Thermite crucible + Sodium over water + Propane cylinders
    fillRect(sim, 310, 210, 315, 267, 'firebrick');
    fillRect(sim, 375, 210, 380, 267, 'firebrick');
    fillRect(sim, 310, 262, 380, 267, 'firebrick');
    fillRect(sim, 318, 232, 372, 261, 'thermite');
    fillRect(sim, 338, 224, 352, 231, 'magnesium');

    fillRect(sim, 412, 196, 416, 267, 'glass');
    fillRect(sim, 480, 196, 484, 267, 'glass');
    fillRect(sim, 418, 228, 478, 266, 'water');
    spawnPropaneCanister(sim, 168, 245);
    spawnOakCrate(sim, 290, 245, 14);
  } else if (id === 'electronics_lab') {
    fillRect(sim, 0, 276, WORLD_WIDTH - 1, WORLD_HEIGHT - 7, 'basalt');
    // Circuit 1: Battery -> Copper Wire -> Amber LED + Cyan LED + Red LED + Tungsten Lamp
    fillRect(sim, 48, 118, 66, 134, 'battery');
    fillRect(sim, 66, 124, 240, 127, 'copper_wire');
    fillRect(sim, 110, 124, 118, 132, 'amber_led');
    fillRect(sim, 152, 124, 160, 132, 'cyan_led');
    fillRect(sim, 194, 124, 202, 132, 'red_led');
    fillRect(sim, 236, 120, 248, 134, 'tungsten_filament');

    // Circuit 2: Battery -> Copper -> Saltwater Electrolysis Beaker
    fillRect(sim, 64, 196, 80, 210, 'battery');
    fillRect(sim, 80, 202, 178, 205, 'copper_wire');
    fillRect(sim, 174, 180, 178, 250, 'graphite');
    fillRect(sim, 168, 176, 172, 258, 'glass');
    fillRect(sim, 260, 176, 264, 258, 'glass');
    fillRect(sim, 168, 254, 264, 258, 'glass');
    fillRect(sim, 179, 202, 258, 253, 'saltwater');

    // Circuit 3: High-Voltage Spark Igniter + Heater + Survey Crawler
    fillRect(sim, 326, 188, 342, 202, 'battery');
    fillRect(sim, 342, 194, 410, 197, 'copper_wire');
    fillRect(sim, 410, 190, 420, 200, 'spark_emitter');
    fillRect(sim, 380, 198, 392, 208, 'heater_coil');

    sim.rigs.spawnEntity('crawler', 360, 260, true);
  } else {
    // Clean Scientific Crucible
    sim.rigs.spawnEntity('kaya', 256, 280, true);
  }

  sim.grid.markAllDirty();
  return meta;
}
