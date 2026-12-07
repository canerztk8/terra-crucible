import { describe, expect, it } from 'vitest';
import { ElementRegistry } from '../src/engine/elements/registry';
import { SimulationEngine } from '../src/engine/sim/SimulationEngine';
import { extractMarchingSquaresContour } from '../src/engine/sim/RigidBodyBridge';
import { solveTwoBoneIK } from '../src/engine/tools/RigMotionEngine';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../src/engine/sim/WorldGrid';
import { DEFAULT_NPC_CONFIG, PRESET_LIST, loadPreset } from '../src/engine/sim/Presets';
import { ELEMENT_ICON_KEY, ICON_SVGS } from '../src/data/elementIcons';
import { DEFAULT_LIGHTING } from '../src/engine/render/WebGL2Renderer';
import { deserializeWorld, serializeWorld, stampBlueprint } from '../src/engine/sim/WorldSerializer';
import { sharedWasmAccelerator } from '../src/engine/wasm/WasmAccelerator';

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

    // 3. Sodium + water -> exothermic spike + hydrogen/fire (spaced away from HCl beaker so blast wave doesn't blow it apart)
    for (let x = 280; x <= 288; x++) sim.grid.setCellByKey(x, 121, 'stone');
    for (let x = 281; x <= 287; x++) {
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
      for (let x = 279; x <= 289; x++) {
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

  it('maps all 210 elements in ElementRegistry to valid bundled SVG icon paths', () => {
    const reg = new ElementRegistry();
    expect(reg.elements.length).toBeGreaterThanOrEqual(210);
    for (const el of reg.elements) {
      const iconKey = ELEMENT_ICON_KEY[el.key];
      expect(iconKey, `Missing iconKey for ${el.key}`).toBeTruthy();
      expect(ICON_SVGS[iconKey], `Missing SVG body for ${iconKey}`).toContain('<path');
    }
  });

  it('activates embedded Rust WASM kernel and executes pressure Jacobi relaxation', () => {
    expect(sharedWasmAccelerator.backend).toBe('rust-wasm');
    const sim = new SimulationEngine(new ElementRegistry());
    expect(sim.backendName).toBe('rust-wasm');
    sim.pressure.addImpulse(200, 200, 12, 24);
    sim.pressure.addShockwave(200, 200, 12, 18);
    sim.step();
    expect(sim.pressure.sampleShockAt(200, 200)).toBeGreaterThan(0);
  });

  it('shifts boiling point under Clausius-Clapeyron pressure and wicks moisture with pH litmus response', () => {
    const sim = new SimulationEngine(new ElementRegistry());
    expect(sim.systems.effectiveBoilPoint(100, 10)).toBeGreaterThan(
      sim.systems.effectiveBoilPoint(100, 0)
    );

    // Porous sponge rock above water in sealed stone cup absorbs moisture upward (#2)
    for (let y = 99; y <= 102; y++) {
      sim.grid.setCellByKey(99, y, 'stone');
      sim.grid.setCellByKey(101, y, 'stone');
    }
    sim.grid.setCellByKey(100, 102, 'stone');
    sim.grid.setCellByKey(100, 101, 'water');
    sim.grid.setCellByKey(100, 100, 'sponge_rock');

    // Acid & Base pH response via litmus (#11)
    sim.grid.setCellByKey(140, 100, 'litmus');
    sim.grid.setCellByKey(141, 100, 'hcl');
    sim.grid.setCellByKey(160, 100, 'litmus');
    sim.grid.setCellByKey(161, 100, 'lye');
    for (let x = 139; x <= 142; x++) sim.grid.setCellByKey(x, 101, 'glass');
    for (let x = 159; x <= 162; x++) sim.grid.setCellByKey(x, 101, 'glass');
    for (const wx of [139, 142, 159, 162]) {
      sim.grid.setCellByKey(wx, 100, 'glass');
      sim.grid.setCellByKey(wx, 99, 'glass');
    }

    for (let i = 0; i < 6; i++) sim.step();

    expect(sim.grid.energy[100 * WORLD_WIDTH + 100]).toBeGreaterThan(0);
    expect(sim.grid.ph[100 * WORLD_WIDTH + 140]).toBeLessThan(60);
    expect(sim.grid.ph[100 * WORLD_WIDTH + 160]).toBeGreaterThan(80);
  });

  it('performs metallurgy smelting, copper sulfate electroplating, and uranium fission with boron moderation', () => {
    const sim = new SimulationEngine(new ElementRegistry());

    // Insulated firebrick furnace for high-carbon steel forging + copper sulfate electroplating
    for (let x = 79; x <= 86; x++) {
      sim.grid.setCellByKey(x, 119, 'firebrick', 1300);
      sim.grid.setCellByKey(x, 122, 'firebrick', 1300);
    }
    sim.grid.setCellByKey(79, 120, 'firebrick', 1300);
    sim.grid.setCellByKey(79, 121, 'firebrick', 1300);
    sim.grid.setCellByKey(86, 120, 'firebrick', 1300);
    sim.grid.setCellByKey(86, 121, 'firebrick', 1300);

    for (let i = 0; i < 6; i++) {
      sim.grid.setCellByKey(80 + i, 120, 'iron', 1300);
      sim.grid.setCellByKey(80 + i, 121, 'charcoal', 1300);
      sim.grid.setCellByKey(110 + i, 120, 'copper_sulfate');
      sim.grid.setCellByKey(110 + i, 121, 'iron');
    }

    // Uranium target hit by fast neutron (#19)
    for (let y = 148; y <= 152; y++) {
      for (let x = 220; x <= 224; x++) {
        sim.grid.setCellByKey(x, y, 'uranium');
      }
    }
    sim.grid.setCellByKey(216, 150, 'neutron');
    sim.grid.vx[150 * WORLD_WIDTH + 216] = 3.2;

    // Control rod neutron absorption
    sim.grid.setCellByKey(260, 150, 'control_rod');
    sim.grid.setCellByKey(257, 150, 'neutron');
    sim.grid.vx[150 * WORLD_WIDTH + 257] = 3.0;

    for (let i = 0; i < 30; i++) sim.step();

    expect(sim.systems.fissionEvents).toBeGreaterThan(0);
    expect(sim.grid.matId[150 * WORLD_WIDTH + 260]).toBe(sim.registry.getId('control_rod'));

    const steelId = sim.registry.getId('high_carbon_steel');
    const copperId = sim.registry.getId('copper');
    let madeSteel = false;
    let platedCopper = false;
    for (let y = 118; y <= 123; y++) {
      for (let x = 78; x <= 88; x++) {
        if (sim.grid.matId[y * WORLD_WIDTH + x] === steelId) madeSteel = true;
      }
      for (let x = 108; x <= 118; x++) {
        if (sim.grid.matId[y * WORLD_WIDTH + x] === copperId) platedCopper = true;
      }
    }
    expect(madeSteel).toBe(true);
    expect(platedCopper).toBe(true);
  });

  it('evaluates digital logic gates, extends hydraulic pistons, and traces optical laser heating', () => {
    const sim = new SimulationEngine(new ElementRegistry());

    // Unpowered NOT gate outputs HIGH to output wire (#32)
    sim.grid.setCellByKey(100, 100, 'gate_not');
    sim.grid.setCellByKey(101, 100, 'copper_wire');

    // Powered Hydraulic Piston extends piston_arm (#29)
    sim.grid.setCellByKey(120, 100, 'battery');
    sim.grid.setCellByKey(121, 100, 'hydraulic_piston');

    // Coherent Laser Emitter shoots right into oak_wood block (#8)
    sim.grid.setCellByKey(150, 120, 'laser_emitter');
    sim.grid.charge[120 * WORLD_WIDTH + 150] = 255;
    for (let y = 118; y <= 122; y++) {
      sim.grid.setCellByKey(170, y, 'oak_wood');
    }

    let wirePulsed = false;
    for (let i = 0; i < 6; i++) {
      sim.step();
      if (sim.grid.charge[100 * WORLD_WIDTH + 101] >= 120) wirePulsed = true;
    }

    expect(sim.grid.charge[100 * WORLD_WIDTH + 100]).toBe(255);
    expect(wirePulsed).toBe(true);
    expect(sim.grid.matId[99 * WORLD_WIDTH + 121]).toBe(sim.registry.getId('piston_arm'));
    expect(sim.optics.beams.length).toBeGreaterThan(0);
    expect(sim.grid.temp[120 * WORLD_WIDTH + 170]).toBeGreaterThan(50);
  });

  it('drives motorized rover vehicle forward across stone road (#34)', () => {
    const sim = new SimulationEngine(new ElementRegistry());
    for (let y = 260; y <= 265; y++) {
      for (let x = 140; x <= 320; x++) {
        sim.grid.setCellByKey(x, y, 'stone');
      }
    }
    const [chassis, rw, fw] = sim.rigidBodies.spawnMotorVehicle(sim.grid, 180, 248, 0.08);
    const startX = chassis.x;
    for (let i = 0; i < 45; i++) sim.step();
    if (chassis.x <= startX + 4) {
      throw new Error(`Rover trace chassis=(${chassis.x.toFixed(2)},${chassis.y.toFixed(2)},a=${chassis.angle.toFixed(3)}) rw=(${rw.x.toFixed(2)},${rw.y.toFixed(2)}) fw=(${fw.x.toFixed(2)},${fw.y.toFixed(2)})`);
    }
    expect(chassis.x).toBeGreaterThan(startX + 4);
  });

  it('supports Undo/Redo, .tcworld.json save/load, Blueprints, Multi-Sector streaming, ModPacks, Symmetry & Freeze', () => {
    const sim = new SimulationEngine(new ElementRegistry());
    const stoneId = sim.registry.getId('stone');

    // 1. Freeze stasis keeps 180C water from boiling & Symmetry mirrors across X axis (#45, #46)
    sim.grid.paintBrush(100, 100, 1, stoneId, 'circle', true, 'x');
    expect(sim.grid.matId[100 * WORLD_WIDTH + (WORLD_WIDTH - 1 - 100)]).toBe(stoneId);

    sim.grid.setCellByKey(200, 200, 'water', 180);
    sim.grid.paintFreezeZone(200, 200, 2, true);
    sim.step();
    expect(sim.grid.matId[200 * WORLD_WIDTH + 200]).toBe(sim.registry.getId('water'));

    // 2. Undo / Redo snapshot round-trip (#44)
    sim.history.pushSnapshot(sim.grid, sim.ambientTemp);
    sim.grid.setCellByKey(300, 200, 'iron');
    expect(sim.history.undo(sim.grid, sim.ambientTemp)).toBe(true);
    expect(sim.grid.matId[200 * WORLD_WIDTH + 300]).toBe(0);
    expect(sim.history.redo(sim.grid, sim.ambientTemp)).toBe(true);
    expect(sim.grid.matId[200 * WORLD_WIDTH + 300]).toBe(sim.registry.getId('iron'));

    // 3. Blueprint Stamp & .tcworld.json Serializer (#43)
    stampBlueprint(sim, 'logic_adder', 448, 240);
    const json = serializeWorld(sim, DEFAULT_LIGHTING, 'empty_sandbox', DEFAULT_NPC_CONFIG);
    sim.clearAll();
    deserializeWorld(sim, json);
    expect(sim.grid.matId[240 * WORLD_WIDTH + 448]).toBeGreaterThanOrEqual(0);
    expect(sim.grid.matId.some((v) => v === sim.registry.getId('gate_xor'))).toBe(true);

    // 4. Multi-Sector Streaming (#41)
    sim.grid.setCellByKey(12, 12, 'titanium');
    sim.streaming.switchSector(sim, 1, 0);
    sim.step();
    expect(sim.grid.activeParticles).toBeGreaterThan(500);
    sim.streaming.switchSector(sim, 0, 0);
    expect(sim.grid.matId[12 * WORLD_WIDTH + 12]).toBe(sim.registry.getId('titanium'));

    // 5. Custom Element ModPack Export / Import (#49)
    const regA = new ElementRegistry();
    regA.registerElement({
      key: 'aerogel_test',
      name: 'Silica Aerogel',
      formula: 'SiO₂-Aero',
      category: 'geology',
      state: 'solid',
      colors: ['#9ec8db'],
      density: 180,
      viscosity: 1,
      dispersion: 0,
      repose: 1,
      thermal: { conductivity: 0.01, specificHeat: 0.8, flammability: 0, burnTemp: 0, burnRate: 0 },
      electrical: { conductivity: 0, resistance: 1 },
      mechanical: { hardness: 2, blastResistance: 1, porosity: 0.9, corrodible: 0.1 },
      optical: { opacity: 0.4, emission: [0, 0, 0], metallic: 0, roughness: 0.3, blackbody: false },
      tags: ['solid'],
      description: 'Ultra-low-density porous thermal insulator.',
    });
    const pack = regA.exportModPack('aerogel-pack');
    const regB = new ElementRegistry();
    expect(regB.importModPack(pack).addedElements).toBeGreaterThanOrEqual(1);
    expect(regB.getId('aerogel_test')).toBeGreaterThan(0);
  });

  it('connects bunker lamp in alpine_dam and heater_coil in electronics_lab cleanly at 896x512', () => {
    const sx = (v: number) => Math.round((v / 512) * WORLD_WIDTH);
    const sy = (v: number) => Math.round((v / 320) * WORLD_HEIGHT);

    const sim = new SimulationEngine(new ElementRegistry());
    loadPreset(sim, 'alpine_dam');
    for (let i = 0; i < 24; i++) sim.step();

    const lampId = sim.registry.getId('lamp_copper');
    const filId = sim.registry.getId('tungsten_filament');
    let lampEnergized = false;
    let maxLampTemp = 20;
    for (let y = sy(224); y <= sy(229); y++) {
      for (let x = sx(380); x <= sx(387); x++) {
        const idx = y * WORLD_WIDTH + x;
        const m = sim.grid.matId[idx];
        if (m === lampId || m === filId) {
          if (sim.grid.charge[idx] > 0) lampEnergized = true;
          maxLampTemp = Math.max(maxLampTemp, sim.grid.temp[idx]);
        }
      }
    }
    expect(lampEnergized || maxLampTemp > 20.5).toBe(true);

    loadPreset(sim, 'electronics_lab');
    for (let i = 0; i < 24; i++) sim.step();

    const heaterId = sim.registry.getId('heater_coil');
    let maxHeaterTemp = 20;
    for (let y = sy(197); y <= sy(208); y++) {
      for (let x = sx(380); x <= sx(392); x++) {
        const idx = y * WORLD_WIDTH + x;
        if (sim.grid.matId[idx] === heaterId) {
          maxHeaterTemp = Math.max(maxHeaterTemp, sim.grid.temp[idx]);
        }
      }
    }
    expect(maxHeaterTemp).toBeGreaterThan(22);
  });

  it('levels stacked water flat via hydrostatics without forming mountains and floats light powders', () => {
    const sim = new SimulationEngine(new ElementRegistry());
    const waterId = sim.registry.getId('water');
    const sawdustId = sim.registry.getId('sawdust');

    // Wide flat stone floor (220 px wide) with end walls
    for (let x = 200; x <= 420; x++) {
      sim.grid.setCellByKey(x, 300, 'stone');
      sim.grid.setCellByKey(x, 301, 'stone');
    }
    for (let y = 240; y <= 300; y++) {
      sim.grid.setCellByKey(200, y, 'stone');
      sim.grid.setCellByKey(420, y, 'stone');
    }

    // Stack a tall 20x36 column of water (720 cells) in the center
    let initialWater = 0;
    for (let y = 264; y < 300; y++) {
      for (let x = 300; x < 320; x++) {
        sim.grid.setCell(x, y, waterId);
        initialWater++;
      }
    }

    for (let i = 0; i < 160; i++) sim.step();

    let minX = WORLD_WIDTH;
    let maxX = 0;
    let minY = 512;
    let maxY = 0;
    let remainingWater = 0;
    for (let y = 240; y < 300; y++) {
      for (let x = 201; x < 420; x++) {
        if (sim.grid.matId[y * WORLD_WIDTH + x] === waterId) {
          remainingWater++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    const finalHeight = maxY - minY + 1;
    const finalWidth = maxX - minX + 1;
    expect(remainingWater).toBe(initialWater);
    expect(finalHeight).toBeLessThanOrEqual(8); // flattened from 36 px tall!
    expect(finalWidth).toBeGreaterThanOrEqual(110); // spread wide across the floor!

    // Light powder (sawdust, 320 kg/m³) submerged under water floats upward
    for (let x = 500; x <= 510; x++) sim.grid.setCellByKey(x, 300, 'glass');
    for (let y = 285; y <= 300; y++) {
      sim.grid.setCellByKey(500, y, 'glass');
      sim.grid.setCellByKey(510, y, 'glass');
    }
    for (let x = 501; x < 510; x++) {
      sim.grid.setCell(x, 299, sawdustId);
      for (let y = 292; y < 299; y++) sim.grid.setCell(x, y, waterId);
    }
    for (let i = 0; i < 45; i++) sim.step();
    let sawdustSumY = 0;
    let sawdustCount = 0;
    let waterSumY = 0;
    let waterCount = 0;
    for (let y = 285; y < 300; y++) {
      for (let x = 501; x < 510; x++) {
        const m = sim.grid.matId[y * WORLD_WIDTH + x];
        if (m === sawdustId) { sawdustSumY += y; sawdustCount++; }
        if (m === waterId) { waterSumY += y; waterCount++; }
      }
    }
    expect(sawdustCount).toBeGreaterThan(0);
    expect(sawdustSumY / sawdustCount).toBeLessThan(waterSumY / waterCount);
  });

  it('conserves thermal stability, prevents wet_wood water deletion, and conserves cloud rain mass', () => {
    const sim = new SimulationEngine(new ElementRegistry());
    const waterId = sim.registry.getId('water');
    const cloudId = sim.registry.getId('cloud_vapor');

    // 1. Low-specific-heat mercury thermal conduction never overshoots bounds [20, 150]
    for (let x = 100; x <= 106; x++) sim.grid.setCellByKey(x, 200, 'glass');
    for (let y = 196; y <= 200; y++) {
      sim.grid.setCellByKey(100, y, 'glass');
      sim.grid.setCellByKey(106, y, 'glass');
    }
    sim.grid.setCellByKey(102, 199, 'mercury', 150);
    sim.grid.setCellByKey(103, 199, 'mercury', 20);
    for (let i = 0; i < 30; i++) {
      sim.step();
      for (let x = 101; x <= 105; x++) {
        const t = sim.grid.temp[199 * WORLD_WIDTH + x];
        expect(t).toBeGreaterThanOrEqual(19.5);
        expect(t).toBeLessThanOrEqual(150.5);
      }
    }

    // 2. wet_wood does NOT infinitely eat water
    for (let x = 140; x <= 146; x++) sim.grid.setCellByKey(x, 200, 'wet_wood');
    for (let y = 195; y <= 200; y++) {
      sim.grid.setCellByKey(140, y, 'glass');
      sim.grid.setCellByKey(146, y, 'glass');
    }
    for (let x = 141; x <= 145; x++) sim.grid.setCell(x, 199, waterId);
    for (let i = 0; i < 60; i++) sim.step();
    let remainingWater = 0;
    for (let y = 195; y <= 199; y++) {
      for (let x = 141; x <= 145; x++) {
        if (sim.grid.matId[y * WORLD_WIDTH + x] === waterId) remainingWater++;
      }
    }
    expect(remainingWater).toBe(5);

    // 3. Cloud precipitation conserves mass (cloud_vapor + water <= initial cloud cells)
    for (let x = 300; x < 320; x++) {
      sim.grid.setCell(x, 40, cloudId, 12);
    }
    for (let i = 0; i < 200; i++) sim.step();
    let totalH2O = 0;
    for (let y = 0; y < 512; y++) {
      for (let x = 250; x < 380; x++) {
        const m = sim.grid.matId[y * WORLD_WIDTH + x];
        if (m === cloudId || m === waterId) totalH2O++;
      }
    }
    expect(totalH2O).toBeLessThanOrEqual(20);
  });

  it('enforces bounded realistic biology (no ocean-to-grass takeover, moisture-gated germination, heat wilting)', () => {
    const sim = new SimulationEngine(new ElementRegistry());
    const waterId = sim.registry.getId('water');
    const grassId = sim.registry.getId('grass');
    const dryLeafId = sim.registry.getId('dry_leaf');

    // 1. Single grass pixel next to a 100-cell water pool must NOT convert the pool into solid grass
    for (let x = 100; x <= 121; x++) sim.grid.setCellByKey(x, 210, 'glass');
    for (let y = 200; y <= 210; y++) {
      sim.grid.setCellByKey(100, y, 'glass');
      sim.grid.setCellByKey(121, y, 'glass');
    }
    for (let y = 205; y < 210; y++) {
      for (let x = 101; x <= 120; x++) sim.grid.setCell(x, y, waterId);
    }
    sim.grid.setCell(101, 204, grassId);

    // 2. Dry seed on dry dirt stays seed (does NOT germinate without moisture)
    for (let x = 198; x <= 202; x++) sim.grid.setCellByKey(x, 210, 'stone');
    for (let y = 207; y <= 210; y++) {
      sim.grid.setCellByKey(198, y, 'stone');
      sim.grid.setCellByKey(202, y, 'stone');
    }
    for (let x = 199; x <= 201; x++) sim.grid.setCellByKey(x, 209, 'dirt');
    sim.grid.setCellByKey(200, 208, 'seed');

    // 3. Overheated grass (110°C) wilts into dry_leaf (tray keeps dry_leaf powder in place)
    for (let x = 259; x <= 261; x++) sim.grid.setCellByKey(x, 210, 'stone');
    sim.grid.setCellByKey(259, 209, 'stone');
    sim.grid.setCellByKey(261, 209, 'stone');
    sim.grid.setCell(260, 209, grassId, 110);

    for (let i = 0; i < 80; i++) {
      sim.grid.temp[209 * WORLD_WIDTH + 260] = 110;
      sim.grid.markDirty(260, 209);
      sim.step();
    }

    let grassCount = 0;
    for (let y = 200; y < 210; y++) {
      for (let x = 101; x <= 120; x++) {
        if (sim.grid.matId[y * WORLD_WIDTH + x] === grassId) grassCount++;
      }
    }
    expect(grassCount).toBeLessThanOrEqual(4); // never turns the pool into grass!
    expect(sim.grid.matId[208 * WORLD_WIDTH + 200]).toBe(sim.registry.getId('seed')); // dry seed did not germinate
    expect(sim.grid.matId[209 * WORLD_WIDTH + 260]).toBe(dryLeafId); // overheated grass wilted
  });

  it('propagates confined methane chain detonation with real cave overpressure, tunnel blast wind, and wall breach', () => {
    const sim = new SimulationEngine(new ElementRegistry());
    const methaneId = sim.registry.getId('methane');
    const brickId = sim.registry.getId('brick');

    // Build an enclosed cave tunnel (x=180..310, y=200..240) with stone walls and a brick plug at x=300..303
    for (let x = 180; x <= 310; x++) {
      for (let t = 0; t < 4; t++) {
        sim.grid.setCellByKey(x, 200 + t, 'stone');
        sim.grid.setCellByKey(x, 236 + t, 'stone');
      }
    }
    for (let y = 200; y <= 240; y++) {
      for (let t = 0; t < 4; t++) {
        sim.grid.setCellByKey(180 + t, y, 'stone');
      }
      for (let t = 0; t < 3; t++) {
        sim.grid.setCell(300 + t, y, brickId);
      }
    }

    // Fill cave chamber (x=186..256, y=206..234) with methane
    let initialMethane = 0;
    for (let y = 206; y <= 234; y++) {
      for (let x = 186; x <= 256; x++) {
        sim.grid.setCell(x, y, methaneId);
        initialMethane++;
      }
    }

    let initialBrick = 0;
    for (let y = 204; y < 236; y++) {
      for (let x = 300; x <= 302; x++) {
        if (sim.grid.matId[y * WORLD_WIDTH + x] === brickId) initialBrick++;
      }
    }

    // Ignite ONLY a tiny 3x3 spark at the far left end of the cave
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        sim.grid.setCellByKey(188 + dx, 220 + dy, 'fire', 1100);
      }
    }

    let peakTunnelPressure = 0;
    let peakTunnelWindX = 0;
    for (let i = 0; i < 40; i++) {
      sim.step();
      const [wx, , p] = sim.pressure.sampleWindAt(282, 220);
      if (Math.abs(p) > peakTunnelPressure) peakTunnelPressure = Math.abs(p);
      if (wx > peakTunnelWindX) peakTunnelWindX = wx;
    }

    let remainingMethane = 0;
    for (let y = 204; y < 236; y++) {
      for (let x = 184; x <= 299; x++) {
        if (sim.grid.matId[y * WORLD_WIDTH + x] === methaneId) remainingMethane++;
      }
    }
    let remainingBrick = 0;
    for (let y = 204; y < 236; y++) {
      for (let x = 300; x <= 302; x++) {
        if (sim.grid.matId[y * WORLD_WIDTH + x] === brickId) remainingBrick++;
      }
    }

    // Entire methane pocket chain-detonated (not just one 8px spot!)
    expect(remainingMethane).toBeLessThan(initialMethane * 0.25);
    // High confined overpressure & outward blast wind raced down the cave tunnel
    expect(peakTunnelPressure).toBeGreaterThan(20);
    expect(peakTunnelWindX).toBeGreaterThan(2.0);
    // Overpressure/shockwave fractured the distant brick wall plug
    expect(remainingBrick).toBeLessThan(initialBrick);
  });
});
