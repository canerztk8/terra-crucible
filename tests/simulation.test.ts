import { describe, expect, it } from 'vitest';
import { ElementRegistry } from '../src/engine/elements/registry';
import { SimulationEngine } from '../src/engine/sim/SimulationEngine';
import { extractMarchingSquaresContour } from '../src/engine/sim/RigidBodyBridge';
import { solveTwoBoneIK } from '../src/engine/tools/RigMotionEngine';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../src/engine/sim/WorldGrid';
import { DEFAULT_NPC_CONFIG, PRESET_LIST, loadPreset } from '../src/engine/sim/Presets';
import { ELEMENT_ICON_KEY, ICON_SVGS } from '../src/data/elementIcons';

describe('Terra Crucible Simulation & Physics Suite', () => {
  it('registers >= 125 realistic elements with intact phase/reaction targets', () => {
    const reg = new ElementRegistry();
    expect(reg.elements.length).toBeGreaterThanOrEqual(125);
    expect(reg.getId('air')).toBe(0);
    expect(reg.compiledReactions.size).toBeGreaterThanOrEqual(150);

    const seenKeys = new Set<string>();
    for (const el of reg.elements) {
      expect(seenKeys.has(el.key)).toBe(false);
      seenKeys.add(el.key);
    }
  });

  it('simulates gravity, sand sinking in water, oil floating, and hydrogen rising', () => {
    const sim = new SimulationEngine(new ElementRegistry());
    const sandId = sim.registry.getId('sand');
    const waterId = sim.registry.getId('water');
    const oilId = sim.registry.getId('oil');
    const h2Id = sim.registry.getId('hydrogen');
    const stoneId = sim.registry.getId('stone');

    // Stone beaker x=90..110, y=92..100
    for (let x = 90; x <= 110; x++) sim.grid.setCell(x, 100, stoneId);
    for (let y = 92; y <= 100; y++) {
      sim.grid.setCell(90, y, stoneId);
      sim.grid.setCell(110, y, stoneId);
    }

    // Water layer y=96..99, sand dropped at y=90
    for (let y = 96; y <= 99; y++) {
      for (let x = 91; x <= 109; x++) sim.grid.setCell(x, y, waterId);
    }
    sim.grid.setCell(100, 90, sandId);

    // Oil dropped at y=98 inside water, hydrogen at y=85
    sim.grid.setCell(96, 98, oilId);
    sim.grid.setCell(102, 85, h2Id);

    for (let i = 0; i < 40; i++) sim.step();

    // Sand (or hydrated wet_sand) should have sunk to y=99 (resting on stone floor)
    const wetSandId = sim.registry.getId('wet_sand');
    let foundSandAtBottom = false;
    for (let x = 91; x <= 109; x++) {
      const m = sim.grid.matId[99 * WORLD_WIDTH + x];
      if (m === sandId || m === wetSandId) foundSandAtBottom = true;
    }
    expect(foundSandAtBottom).toBe(true);

    // Oil should have floated above y=98
    let oilY = 999;
    for (let y = 90; y <= 99; y++) {
      for (let x = 91; x <= 109; x++) {
        if (sim.grid.matId[y * WORLD_WIDTH + x] === oilId) oilY = Math.min(oilY, y);
      }
    }
    expect(oilY).toBeLessThan(98);

    // Hydrogen should have risen well above y=85
    let h2MinY = 999;
    for (let y = 0; y < 85; y++) {
      for (let x = 90; x <= 115; x++) {
        if (sim.grid.matId[y * WORLD_WIDTH + x] === h2Id) h2MinY = Math.min(h2MinY, y);
      }
    }
    expect(h2MinY).toBeLessThan(80);
  });

  it('handles thermodynamic phase changes: freeze, boil, iron melt, sand-to-glass', () => {
    const sim = new SimulationEngine(new ElementRegistry());

    // Water freezes < 0°C and boils > 100°C
    sim.grid.setCellByKey(50, 50, 'water', -20);
    sim.grid.setCellByKey(60, 50, 'water', 140);
    // Iron melts > 1538°C, sand melts > 1700°C
    sim.grid.setCellByKey(70, 50, 'iron', 1700);
    sim.grid.setCellByKey(80, 50, 'sand', 1850);

    sim.step();

    expect(sim.grid.matId[50 * WORLD_WIDTH + 50]).toBe(sim.registry.getId('ice'));
    expect(sim.grid.matId[50 * WORLD_WIDTH + 60]).toBe(sim.registry.getId('steam'));
    expect(sim.grid.matId[50 * WORLD_WIDTH + 70]).toBe(sim.registry.getId('molten_iron'));
    expect(sim.grid.matId[50 * WORLD_WIDTH + 80]).toBe(sim.registry.getId('molten_glass'));
  });

  it('triggers realistic chemical reactions: sodium+water, magma+water->obsidian, HCl+limestone->CO2', () => {
    const sim = new SimulationEngine(new ElementRegistry());

    // 1. Magma + water -> obsidian + steam (contained cup)
    for (let x = 196; x <= 204; x++) sim.grid.setCellByKey(x, 121, 'stone');
    for (let y = 115; y <= 121; y++) {
      sim.grid.setCellByKey(196, y, 'stone');
      sim.grid.setCellByKey(204, y, 'stone');
    }
    for (let x = 197; x <= 203; x++) {
      sim.grid.setCellByKey(x, 120, 'magma', 1320);
      sim.grid.setCellByKey(x, 119, 'water', 20);
    }

    // 2. HCl + limestone -> CO2 + brine (contained cup)
    for (let x = 216; x <= 224; x++) sim.grid.setCellByKey(x, 121, 'stone');
    for (let y = 115; y <= 121; y++) {
      sim.grid.setCellByKey(216, y, 'stone');
      sim.grid.setCellByKey(224, y, 'stone');
    }
    for (let x = 217; x <= 223; x++) {
      sim.grid.setCellByKey(x, 120, 'limestone');
      sim.grid.setCellByKey(x, 119, 'hcl');
    }

    // 3. Sodium + water -> exothermic spike + hydrogen/fire
    for (let x = 236; x <= 244; x++) sim.grid.setCellByKey(x, 121, 'stone');
    for (let x = 237; x <= 243; x++) {
      sim.grid.setCellByKey(x, 120, 'water');
      sim.grid.setCellByKey(x, 119, 'sodium');
    }

    for (let i = 0; i < 25; i++) sim.step();

    const obsId = sim.registry.getId('obsidian');
    let hasObsidianOrSteam = false;
    for (let y = 100; y <= 120; y++) {
      for (let x = 195; x <= 205; x++) {
        const m = sim.grid.matId[y * WORLD_WIDTH + x];
        if (m === obsId || m === sim.registry.getId('steam')) hasObsidianOrSteam = true;
      }
    }
    expect(hasObsidianOrSteam).toBe(true);

    let hasCo2OrBrine = false;
    for (let y = 100; y <= 121; y++) {
      for (let x = 216; x <= 224; x++) {
        const m = sim.grid.matId[y * WORLD_WIDTH + x];
        if (m === sim.registry.getId('co2') || m === sim.registry.getId('brine')) hasCo2OrBrine = true;
      }
    }
    expect(hasCo2OrBrine).toBe(true);

    // Sodium + water must heat surrounding area significantly
    let maxNaTemp = 20;
    for (let y = 105; y <= 121; y++) {
      for (let x = 235; x <= 245; x++) {
        maxNaTemp = Math.max(maxNaTemp, sim.grid.temp[y * WORLD_WIDTH + x]);
      }
    }
    expect(maxNaTemp).toBeGreaterThan(80);
  });

  it('propagates electrical charge from battery through copper wire into tungsten filament', () => {
    const sim = new SimulationEngine(new ElementRegistry());
    sim.grid.setCellByKey(100, 100, 'battery');
    for (let x = 101; x <= 108; x++) {
      sim.grid.setCellByKey(x, 100, 'copper_wire');
    }
    sim.grid.setCellByKey(109, 100, 'tungsten_filament');

    for (let i = 0; i < 16; i++) sim.step();

    // Filament should have energized or heated up via Joule heating
    const filIdx = 100 * WORLD_WIDTH + 109;
    expect(sim.grid.temp[filIdx]).toBeGreaterThan(22);
  });

  it('spikes Eulerian PressureField on detonation and carves craters', () => {
    const sim = new SimulationEngine(new ElementRegistry());
    for (let y = 140; y <= 160; y++) {
      for (let x = 240; x <= 270; x++) {
        sim.grid.setCellByKey(x, y, 'stone');
      }
    }
    sim.detonate(255, 150, 8, 2200);
    const [, , pres] = sim.pressure.sampleWindAt(255, 150);
    expect(pres).toBeGreaterThan(5);
    expect(sim.grid.matId[150 * WORLD_WIDTH + 255]).not.toBe(sim.registry.getId('stone'));
  });

  it('puts static settled chunks to sleep and wakes them immediately upon modification', () => {
    const sim = new SimulationEngine(new ElementRegistry());
    sim.grid.setCellByKey(30, 30, 'stone');
    for (let i = 0; i < 10; i++) sim.step();
    expect(sim.grid.activeChunks).toBe(0);

    sim.grid.setCellByKey(30, 29, 'sand');
    sim.step();
    expect(sim.grid.activeChunks).toBeGreaterThan(0);
  });

  it('extracts simplified Marching Squares hull and destroys burning rigid crate pixels', () => {
    const sim = new SimulationEngine(new ElementRegistry());
    const woodId = sim.registry.getId('pine_wood');
    const size = 10;
    const data = new Uint16Array(size * size).fill(woodId);

    const hull = extractMarchingSquaresContour(data, size, size, 5, 5);
    expect(hull.length).toBeGreaterThanOrEqual(4);

    // Stone floor
    for (let x = 290; x <= 320; x++) sim.grid.setCellByKey(x, 200, 'stone');
    const crate = sim.rigidBodies.addBody('Crate', size, size, data, 305, 190, sim.registry);
    const startCount = crate.pixelCount;
    expect(startCount).toBe(100);

    // Surround crate with intense heat/fire
    for (let y = 185; y <= 198; y++) {
      for (let x = 298; x <= 312; x++) {
        sim.grid.setCellByKey(x, y, 'fire', 1100);
      }
    }
    for (let i = 0; i < 35; i++) sim.step();

    // Crate pixels should have caught fire and eroded
    expect(crate.pixelCount).toBeLessThan(startCount);
  });

  it('solves 2-bone IK limbs and rasterizes Dr. Kaya pixel rig into WorldGrid', () => {
    const ik = solveTwoBoneIK(0, 0, 5, 5, 4.5, 4.5, 1);
    expect(Number.isFinite(ik.kneeX)).toBe(true);
    expect(Number.isFinite(ik.kneeY)).toBe(true);
    expect(Math.hypot(ik.footX, ik.footY)).toBeCloseTo(Math.hypot(5, 5), 2);

    const sim = new SimulationEngine(new ElementRegistry());
    for (let x = 180; x <= 230; x++) sim.grid.setCellByKey(x, 200, 'stone');
    const kaya = sim.rigs.spawnEntity('kaya', 200, 190, true);
    for (let i = 0; i < 10; i++) sim.step();

    expect(kaya.stampedIndices.length).toBeGreaterThan(20);
  });

  it('registers >= 170 realistic elements including Phase 2 emitters, sensors, and energetics', () => {
    const reg = new ElementRegistry();
    expect(reg.elements.length).toBeGreaterThanOrEqual(170);
    for (const key of [
      'concrete_powder',
      'water_source',
      'drain_grate',
      'magma_vent',
      'solar_cell',
      'wind_turbine',
      'sensor_thermal',
      'lamp_copper',
      'blasting_cap',
      'c4',
      'liquid_oxygen',
    ]) {
      expect(reg.getId(key)).toBeGreaterThan(0);
    }
  });

  it('hydrates concrete_powder with water into wet_concrete slurry', () => {
    const sim = new SimulationEngine(new ElementRegistry());
    for (let x = 82; x <= 88; x++) sim.grid.setCellByKey(x, 120, 'stone');
    for (let y = 114; y <= 120; y++) {
      sim.grid.setCellByKey(82, y, 'stone');
      sim.grid.setCellByKey(88, y, 'stone');
    }
    for (let x = 83; x <= 87; x++) {
      sim.grid.setCellByKey(x, 119, 'concrete_powder');
      sim.grid.setCellByKey(x, 118, 'water');
    }

    for (let i = 0; i < 30; i++) sim.step();

    const wetId = sim.registry.getId('wet_concrete');
    const solidId = sim.registry.getId('concrete');
    let found = false;
    for (let y = 115; y <= 119; y++) {
      for (let x = 83; x <= 87; x++) {
        const m = sim.grid.matId[y * WORLD_WIDTH + x];
        if (m === wetId || m === solidId) found = true;
      }
    }
    expect(found).toBe(true);
  });

  it('activates solar_cell electrical output when unoccluded under sunlight and stops when shaded', () => {
    const sim = new SimulationEngine(new ElementRegistry());
    sim.sunlightFactor = 1.0;
    sim.grid.setCellByKey(120, 140, 'solar_cell');
    sim.grid.setCellByKey(121, 140, 'copper_wire');
    sim.step();
    const cellIdx = 140 * WORLD_WIDTH + 120;
    const wireIdx = 140 * WORLD_WIDTH + 121;
    expect(sim.grid.charge[cellIdx]).toBeGreaterThanOrEqual(120);
    expect(sim.grid.charge[wireIdx]).toBeGreaterThanOrEqual(128);

    // Block direct sky above solar cell with opaque stone roof & let charge decay
    for (let x = 118; x <= 122; x++) sim.grid.setCellByKey(x, 134, 'stone');
    for (let i = 0; i < 12; i++) sim.step();
    expect(sim.grid.charge[cellIdx]).toBe(0);
    expect(sim.grid.charge[wireIdx]).toBe(0);
  });

  it('detonates electrical blasting_cap when triggered by battery wire pulse', () => {
    const sim = new SimulationEngine(new ElementRegistry());
    sim.grid.setCellByKey(150, 150, 'battery');
    for (let x = 151; x <= 155; x++) sim.grid.setCellByKey(x, 150, 'copper_wire');
    sim.grid.setCellByKey(156, 150, 'blasting_cap');
    for (let x = 157; x <= 160; x++) sim.grid.setCellByKey(x, 150, 'stone');

    for (let i = 0; i < 16; i++) sim.step();

    const [, , pres] = sim.pressure.sampleWindAt(156, 150);
    expect(pres).toBeGreaterThan(2);
    expect(sim.grid.matId[150 * WORLD_WIDTH + 156]).not.toBe(sim.registry.getId('blasting_cap'));
  });

  it('hovers Arc-Maintenance Drone via PID, drives downward rotor airflow, and shorts in water', () => {
    const sim = new SimulationEngine(new ElementRegistry());
    for (let x = 180; x <= 260; x++) sim.grid.setCellByKey(x, 200, 'stone');
    const drone = sim.rigs.spawnEntity('drone', 220, 185, true);

    for (let i = 0; i < 15; i++) sim.step();
    expect(drone.stampedIndices.length).toBeGreaterThan(10);
    expect(drone.y).toBeLessThan(195);
    const [, wy] = sim.pressure.sampleWindAt(drone.x, drone.y + 4);
    expect(wy).toBeGreaterThan(0);

    // Immerse drone directly in water pool
    for (let y = Math.round(drone.y) - 6; y <= Math.round(drone.y) + 2; y++) {
      for (let x = Math.round(drone.x) - 5; x <= Math.round(drone.x) + 5; x++) {
        sim.grid.setCellByKey(x, y, 'water');
      }
    }
    for (let i = 0; i < 5; i++) sim.step();
    expect(drone.shorted).toBe(true);
  });

  it('expands playable grid to 896x512, keeps NPCs off by default, and spawns opt-in NPCs cleanly', () => {
    expect(WORLD_WIDTH).toBe(896);
    expect(WORLD_HEIGHT).toBe(512);

    const sim = new SimulationEngine(new ElementRegistry());

    // Empty sandbox leaves 0 terrain cells and 0 NPCs
    loadPreset(sim, 'empty_sandbox', DEFAULT_NPC_CONFIG);
    sim.step();
    expect(sim.grid.activeParticles).toBe(0);
    expect(sim.rigs.entities.length).toBe(0);

    // Default Alpine Dam loads diorama with 0 NPCs unless selected
    loadPreset(sim, 'alpine_dam');
    expect(sim.rigs.entities.length).toBe(0);

    // Explicit opt-in spawns all 3 selected NPCs
    loadPreset(sim, 'alpine_dam', { kaya: true, crawler: true, drone: true });
    expect(sim.rigs.entities.length).toBe(3);

    // Ready and empty presets all appear cleanly and Glacial Quarry loads without error
    expect(PRESET_LIST.some((p) => p.id === 'empty_sandbox' && p.category === 'empty')).toBe(true);
    expect(PRESET_LIST.some((p) => p.id === 'flat_lab' && p.category === 'empty')).toBe(true);
    expect(PRESET_LIST.some((p) => p.id === 'glacial_quarry' && p.category === 'ready')).toBe(true);
    loadPreset(sim, 'glacial_quarry');
    sim.step();
    expect(sim.grid.activeParticles).toBeGreaterThan(1000);
  });

  it('maps every element in ElementRegistry to a valid bundled SVG icon path', () => {
    const reg = new ElementRegistry();
    for (const el of reg.elements) {
      const iconKey = ELEMENT_ICON_KEY[el.key];
      expect(iconKey, `Missing iconKey for ${el.key}`).toBeTruthy();
      expect(ICON_SVGS[iconKey], `Missing SVG body for ${iconKey}`).toContain('<path');
    }
  });
});
