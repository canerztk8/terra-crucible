import {
  decodeRleU16,
  decodeSparseTemp,
  encodeRleU16,
  encodeSparseTemp,
} from '../wasm/rleWorker';
import { LightingSettings } from '../render/WebGL2Renderer';
import { NpcSpawnConfig, PresetId } from './Presets';
import { SimulationEngine } from './SimulationEngine';
import { WORLD_CELLS, WORLD_HEIGHT, WORLD_WIDTH } from './WorldGrid';

export interface SerializedWorldFile {
  version: number;
  width: number;
  height: number;
  presetId: PresetId;
  lighting: LightingSettings;
  npcConfig: NpcSpawnConfig;
  matRle: number[];
  tempSparse: number[];
  frozenIndices: number[];
  ambientTemp: number;
  sunlightFactor: number;
  savedAt: string;
}

export type BlueprintId =
  | 'steam_engine'
  | 'hydro_generator'
  | 'logic_adder'
  | 'nuclear_core'
  | 'laser_optics_bench';

export interface BlueprintMeta {
  id: BlueprintId;
  name: string;
  description: string;
  width: number;
  height: number;
}

export const BLUEPRINT_LIST: BlueprintMeta[] = [
  {
    id: 'steam_engine',
    name: 'Boiler & Hydraulic Piston',
    description: 'Pressurized copper firebox, steam boiler, and energized hydraulic actuator',
    width: 46,
    height: 36,
  },
  {
    id: 'hydro_generator',
    name: 'Hydro Pump & Turbine Loop',
    description: 'Powered fluid pump lifting water over a wind-turbine dynamo and LED load',
    width: 44,
    height: 36,
  },
  {
    id: 'logic_adder',
    name: 'Digital Logic Half-Adder',
    description: 'Twin battery inputs driving XOR (Sum) + AND (Carry) digital logic gates & LEDs',
    width: 38,
    height: 24,
  },
  {
    id: 'nuclear_core',
    name: 'Uranium-Boron Fission Reactor',
    description: 'Shielded lead pressure vessel with uranium rods, control rods, and coolant water',
    width: 44,
    height: 38,
  },
  {
    id: 'laser_optics_bench',
    name: 'Focused Laser & Fluorite Bench',
    description: 'Battery-powered laser emitter converging through lens onto fluorite & thermal sensor',
    width: 52,
    height: 22,
  },
];

export function serializeWorld(
  sim: SimulationEngine,
  lighting: LightingSettings,
  presetId: PresetId,
  npcConfig: NpcSpawnConfig
): string {
  const frozenIndices: number[] = [];
  for (let i = 0; i < WORLD_CELLS; i++) {
    if (sim.grid.frozenMask[i] !== 0) frozenIndices.push(i);
  }
  const payload: SerializedWorldFile = {
    version: 2,
    width: WORLD_WIDTH,
    height: WORLD_HEIGHT,
    presetId,
    lighting,
    npcConfig,
    matRle: encodeRleU16(sim.grid.matId),
    tempSparse: encodeSparseTemp(sim.grid.temp, sim.ambientTemp),
    frozenIndices,
    ambientTemp: sim.ambientTemp,
    sunlightFactor: sim.sunlightFactor,
    savedAt: new Date().toISOString(),
  };
  return JSON.stringify(payload);
}

export function deserializeWorld(
  sim: SimulationEngine,
  jsonText: string
): { lighting?: LightingSettings; presetId?: PresetId; npcConfig?: NpcSpawnConfig } {
  const data = JSON.parse(jsonText) as Partial<SerializedWorldFile>;
  if (!Array.isArray(data.matRle) || data.width !== WORLD_WIDTH || data.height !== WORLD_HEIGHT) {
    throw new Error(`Invalid .tcworld.json layout (expected ${WORLD_WIDTH}x${WORLD_HEIGHT})`);
  }

  sim.clearAll();
  const decodedMat = decodeRleU16(data.matRle, WORLD_CELLS);
  sim.grid.matId.set(decodedMat);
  if (Array.isArray(data.tempSparse)) {
    decodeSparseTemp(data.tempSparse, sim.grid.temp, data.ambientTemp ?? 20);
  }
  sim.grid.frozenMask.fill(0);
  if (Array.isArray(data.frozenIndices)) {
    for (const idx of data.frozenIndices) {
      if (idx >= 0 && idx < WORLD_CELLS) sim.grid.frozenMask[idx] = 1;
    }
  }
  for (let i = 0; i < WORLD_CELLS; i++) {
    const m = sim.grid.matId[i];
    sim.grid.ph[i] = sim.registry.defaultPh[m];
    const decay = sim.registry.lifeDecay[m];
    if (decay > 0) sim.grid.life[i] = decay;
  }
  if (typeof data.ambientTemp === 'number') sim.ambientTemp = data.ambientTemp;
  if (typeof data.sunlightFactor === 'number') sim.sunlightFactor = data.sunlightFactor;

  sim.grid.markAllDirty();

  return {
    lighting: data.lighting,
    presetId: data.presetId,
    npcConfig: data.npcConfig,
  };
}

function putRect(
  sim: SimulationEngine,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  key: string,
  tempOverride?: number
): void {
  const id = sim.registry.getId(key);
  for (let y = Math.round(y0); y <= Math.round(y1); y++) {
    for (let x = Math.round(x0); x <= Math.round(x1); x++) {
      sim.grid.setCell(x, y, id, tempOverride);
    }
  }
}

export function stampBlueprint(
  sim: SimulationEngine,
  blueprintId: BlueprintId,
  cx: number,
  cy: number
): void {
  sim.history.pushSnapshot(sim.grid, sim.ambientTemp);

  if (blueprintId === 'steam_engine') {
    const x0 = cx - 22;
    const y0 = cy - 16;
    // Clear interior first
    putRect(sim, x0, y0, x0 + 44, y0 + 32, 'air');
    // Firebrick firebox + heater coil at bottom
    putRect(sim, x0 + 2, y0 + 22, x0 + 26, y0 + 32, 'firebrick');
    putRect(sim, x0 + 4, y0 + 24, x0 + 24, y0 + 30, 'air');
    putRect(sim, x0 + 6, y0 + 28, x0 + 22, y0 + 29, 'heater_coil', 450);
    putRect(sim, x0 + 2, y0 + 28, x0 + 5, y0 + 29, 'battery');
    // Copper boiler filled half with water
    putRect(sim, x0 + 3, y0 + 10, x0 + 25, y0 + 22, 'copper');
    putRect(sim, x0 + 5, y0 + 12, x0 + 23, y0 + 20, 'air');
    putRect(sim, x0 + 5, y0 + 16, x0 + 23, y0 + 20, 'water');
    // Hydraulic piston assembly on top-right
    putRect(sim, x0 + 28, y0 + 18, x0 + 42, y0 + 22, 'steel');
    putRect(sim, x0 + 32, y0 + 12, x0 + 36, y0 + 18, 'hydraulic_piston');
    putRect(sim, x0 + 28, y0 + 14, x0 + 31, y0 + 16, 'battery');
    putRect(sim, x0 + 30, y0 + 6, x0 + 38, y0 + 8, 'conveyor_right');
  } else if (blueprintId === 'hydro_generator') {
    const x0 = cx - 20;
    const y0 = cy - 16;
    putRect(sim, x0, y0, x0 + 40, y0 + 32, 'air');
    putRect(sim, x0, y0 + 28, x0 + 40, y0 + 31, 'pipe_wall');
    putRect(sim, x0, y0 + 6, x0 + 2, y0 + 28, 'pipe_wall');
    putRect(sim, x0 + 38, y0 + 6, x0 + 40, y0 + 28, 'pipe_wall');
    putRect(sim, x0 + 3, y0 + 21, x0 + 37, y0 + 27, 'water');
    putRect(sim, x0 + 10, y0 + 21, x0 + 14, y0 + 24, 'fluid_pump');
    putRect(sim, x0 + 7, y0 + 22, x0 + 9, y0 + 24, 'battery');
    putRect(sim, x0 + 20, y0 + 12, x0 + 25, y0 + 16, 'wind_turbine');
    putRect(sim, x0 + 26, y0 + 12, x0 + 31, y0 + 13, 'copper_wire');
    putRect(sim, x0 + 32, y0 + 11, x0 + 35, y0 + 14, 'cyan_led');
  } else if (blueprintId === 'logic_adder') {
    const x0 = cx - 18;
    const y0 = cy - 10;
    putRect(sim, x0, y0, x0 + 36, y0 + 20, 'pvc_insulator');
    putRect(sim, x0 + 1, y0 + 1, x0 + 35, y0 + 19, 'air');
    // Inputs A & B
    putRect(sim, x0 + 3, y0 + 4, x0 + 6, y0 + 7, 'battery');
    putRect(sim, x0 + 3, y0 + 12, x0 + 6, y0 + 15, 'battery');
    putRect(sim, x0 + 7, y0 + 5, x0 + 14, y0 + 6, 'copper_wire');
    putRect(sim, x0 + 7, y0 + 13, x0 + 14, y0 + 14, 'copper_wire');
    // Bridge wires between gates
    putRect(sim, x0 + 10, y0 + 6, x0 + 11, y0 + 14, 'copper_wire');
    // XOR & AND gates
    putRect(sim, x0 + 15, y0 + 4, x0 + 20, y0 + 8, 'gate_xor');
    putRect(sim, x0 + 15, y0 + 12, x0 + 20, y0 + 16, 'gate_and');
    // Output traces & LEDs
    putRect(sim, x0 + 21, y0 + 5, x0 + 28, y0 + 6, 'copper_wire');
    putRect(sim, x0 + 21, y0 + 13, x0 + 28, y0 + 14, 'copper_wire');
    putRect(sim, x0 + 29, y0 + 4, x0 + 33, y0 + 7, 'cyan_led');
    putRect(sim, x0 + 29, y0 + 12, x0 + 33, y0 + 15, 'amber_led');
  } else if (blueprintId === 'nuclear_core') {
    const x0 = cx - 20;
    const y0 = cy - 18;
    putRect(sim, x0, y0, x0 + 42, y0 + 36, 'lead');
    putRect(sim, x0 + 4, y0 + 4, x0 + 38, y0 + 32, 'air');
    putRect(sim, x0 + 5, y0 + 18, x0 + 37, y0 + 31, 'water');
    // Alternating uranium fuel assemblies and boron control rods
    putRect(sim, x0 + 9, y0 + 12, x0 + 12, y0 + 28, 'uranium', 140);
    putRect(sim, x0 + 15, y0 + 10, x0 + 17, y0 + 26, 'control_rod');
    putRect(sim, x0 + 20, y0 + 12, x0 + 23, y0 + 28, 'uranium', 140);
    putRect(sim, x0 + 26, y0 + 10, x0 + 28, y0 + 26, 'control_rod');
    putRect(sim, x0 + 31, y0 + 12, x0 + 34, y0 + 28, 'uranium', 140);
    putRect(sim, x0 + 19, y0 + 4, x0 + 23, y0 + 6, 'blast_gauge');
  } else if (blueprintId === 'laser_optics_bench') {
    const x0 = cx - 24;
    const y0 = cy - 9;
    putRect(sim, x0, y0, x0 + 48, y0 + 18, 'air');
    putRect(sim, x0, y0 + 16, x0 + 48, y0 + 18, 'steel');
    putRect(sim, x0 + 2, y0 + 7, x0 + 5, y0 + 11, 'battery');
    putRect(sim, x0 + 6, y0 + 7, x0 + 11, y0 + 11, 'laser_emitter');
    putRect(sim, x0 + 22, y0 + 5, x0 + 24, y0 + 13, 'optical_lens');
    putRect(sim, x0 + 36, y0 + 10, x0 + 41, y0 + 15, 'fluorite');
    putRect(sim, x0 + 42, y0 + 10, x0 + 45, y0 + 15, 'oak_wood');
  }
}
