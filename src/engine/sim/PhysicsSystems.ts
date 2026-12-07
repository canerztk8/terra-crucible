import { SoundEngine } from '../audio/SoundEngine';
import { ElementRegistry } from '../elements/registry';
import { PressureField } from './PressureField';
import { WORLD_HEIGHT, WORLD_WIDTH, WorldGrid } from './WorldGrid';

export interface DiscoveryEntry {
  label: string;
  tick: number;
}

export interface OscilloscopeSample {
  tick: number;
  voltage: number;
  temp: number;
}

export class PhysicsSystems {
  public readonly discoveries: DiscoveryEntry[] = [];
  private readonly seenDiscoveryLabels = new Set<string>();

  public readonly oscilloscopeSamples: OscilloscopeSample[] = [];
  public blastPeakPressure = 0;
  public blastPeakShock = 0;
  public lastBlastTick = 0;

  public fissionEvents = 0;
  public earthquakeActiveTicks = 0;
  public earthquakeMagnitude = 0;
  public faultStress = 0;
  public cloudCount = 0;
  public activeFireCount = 0;
  public activeFluidFlowCount = 0;

  // Cached element IDs for fast zero-allocation inner loops
  private ids!: {
    water: number;
    saltwater: number;
    ice: number;
    snow: number;
    sand: number;
    wetSand: number;
    dirt: number;
    mud: number;
    humus: number;
    ash: number;
    cloth: number;
    wetCloth: number;
    oakWood: number;
    wetWood: number;
    grass: number;
    seed: number;
    root: number;
    vine: number;
    limestone: number;
    calcite: number;
    glass: number;
    borosilicate: number;
    quartz: number;
    fluorite: number;
    brick: number;
    stone: number;
    steam: number;
    mist: number;
    cloudVapor: number;
    co2: number;
    liquidCo2: number;
    crudeOil: number;
    heavyOil: number;
    gasoline: number;
    diesel: number;
    tar: number;
    copperSulfate: number;
    copper: number;
    iron: number;
    steel: number;
    highCarbonSteel: number;
    tungstenCarbide: number;
    lead: number;
    titanium: number;
    moltenAluminum: number;
    moltenIron: number;
    moltenSteel: number;
    aluminaSlag: number;
    slag: number;
    uranium: number;
    controlRod: number;
    neutron: number;
    bulletSlug: number;
    litmus: number;
    fire: number;
    blueFlame: number;
    plasma: number;
    arcSpark: number;
    smoke: number;
    spongeRock: number;
    pistonArm: number;
    graphite: number;
    soil: number;
    leaf: number;
    dryLeaf: number;
    moss: number;
    algae: number;
    pineWood: number;
    bark: number;
  };

  constructor(private readonly registry: ElementRegistry) {
    this.cacheIds();
  }

  private cacheIds(): void {
    const r = this.registry;
    this.ids = {
      water: r.getId('water'),
      saltwater: r.getId('saltwater'),
      ice: r.getId('ice'),
      snow: r.getId('snow'),
      sand: r.getId('sand'),
      wetSand: r.getId('wet_sand'),
      dirt: r.getId('dirt'),
      mud: r.getId('mud'),
      humus: r.getId('humus'),
      ash: r.getId('ash'),
      cloth: r.getId('cloth'),
      wetCloth: r.getId('wet_cloth'),
      oakWood: r.getId('oak_wood'),
      wetWood: r.getId('wet_wood'),
      grass: r.getId('grass'),
      seed: r.getId('seed'),
      root: r.getId('root'),
      vine: r.getId('vine'),
      limestone: r.getId('limestone'),
      calcite: r.getId('calcite_speleothem'),
      glass: r.getId('glass'),
      borosilicate: r.getId('borosilicate'),
      quartz: r.getId('quartz'),
      fluorite: r.getId('fluorite'),
      brick: r.getId('brick'),
      stone: r.getId('stone'),
      steam: r.getId('steam'),
      mist: r.getId('mist'),
      cloudVapor: r.getId('cloud_vapor'),
      co2: r.getId('co2'),
      liquidCo2: r.getId('liquid_co2'),
      crudeOil: r.getId('crude_oil'),
      heavyOil: r.getId('heavy_oil'),
      gasoline: r.getId('gasoline'),
      diesel: r.getId('diesel'),
      tar: r.getId('tar'),
      copperSulfate: r.getId('copper_sulfate'),
      copper: r.getId('copper'),
      iron: r.getId('iron'),
      steel: r.getId('steel'),
      highCarbonSteel: r.getId('high_carbon_steel'),
      tungstenCarbide: r.getId('tungsten_carbide'),
      lead: r.getId('lead'),
      titanium: r.getId('titanium'),
      moltenAluminum: r.getId('molten_aluminum'),
      moltenIron: r.getId('molten_iron'),
      moltenSteel: r.getId('molten_steel'),
      aluminaSlag: r.getId('alumina_slag'),
      slag: r.getId('slag'),
      uranium: r.getId('uranium'),
      controlRod: r.getId('control_rod'),
      neutron: r.getId('neutron'),
      bulletSlug: r.getId('bullet_slug'),
      litmus: r.getId('litmus'),
      fire: r.getId('fire'),
      blueFlame: r.getId('blue_flame'),
      plasma: r.getId('plasma'),
      arcSpark: r.getId('arc_spark'),
      smoke: r.getId('smoke'),
      spongeRock: r.getId('sponge_rock'),
      pistonArm: r.getId('piston_arm'),
      graphite: r.getId('graphite'),
      soil: r.getId('soil'),
      leaf: r.getId('leaf'),
      dryLeaf: r.getId('dry_leaf'),
      moss: r.getId('moss'),
      algae: r.getId('algae'),
      pineWood: r.getId('pine_wood'),
      bark: r.getId('bark'),
    };
  }

  public resetStats(): void {
    this.blastPeakPressure = 0;
    this.blastPeakShock = 0;
    this.fissionEvents = 0;
    this.earthquakeActiveTicks = 0;
    this.earthquakeMagnitude = 0;
    this.faultStress = 0;
    this.oscilloscopeSamples.length = 0;
  }

  public recordReaction(label: string, tick: number): void {
    if (!label || this.seenDiscoveryLabels.has(label)) return;
    this.seenDiscoveryLabels.add(label);
    this.discoveries.unshift({ label, tick });
    if (this.discoveries.length > 64) this.discoveries.length = 64;
  }

  public triggerEarthquake(magnitude = 6.2): void {
    this.earthquakeMagnitude = Math.max(1.5, Math.min(9.5, magnitude));
    this.earthquakeActiveTicks = Math.round(35 + magnitude * 14);
    this.faultStress = 0;
  }

  // #1: Clausius-Clapeyron pressure-dependent boil and melt temperature shifts
  public effectiveBoilPoint(baseBoil: number, localPressure: number): number {
    if (baseBoil > 5000) return baseBoil;
    if (localPressure >= 0) {
      return baseBoil + Math.min(98, localPressure * 4.5);
    }
    return baseBoil + Math.max(-35, localPressure * 2.5);
  }

  public effectiveMeltPoint(baseMelt: number, localPressure: number, m: number): number {
    if (baseMelt > 5000) return baseMelt;
    if (m === this.ids.ice) {
      return baseMelt - Math.max(0, Math.min(18, localPressure * 0.45));
    }
    return baseMelt + Math.max(-10, Math.min(40, localPressure * 0.6));
  }

  public beginStep(grid: WorldGrid, pressure: PressureField): void {
    this.cloudCount = 0;
    this.activeFireCount = 0;
    this.activeFluidFlowCount = 0;

    // #23: Seismic fault stress & active earthquake wave shaking
    this.faultStress = Math.min(100, this.faultStress + 0.025);
    if (this.earthquakeActiveTicks > 0) {
      this.earthquakeActiveTicks--;
      const phase = Math.sin(grid.tickCount * 1.45);
      const mag = this.earthquakeMagnitude;
      const pushX = phase * mag * 0.85;
      const pushY = Math.cos(grid.tickCount * 1.9) * mag * 0.45;
      // Inject global deep shear waves across lower strata pressure grid
      for (let rx = 32; rx < WORLD_WIDTH - 32; rx += 64) {
        pressure.addImpulse(rx, WORLD_HEIGHT - 36, 48, Math.abs(phase) * mag * 0.4, pushX, pushY);
      }
      // Dislodge surface powders across sampled columns so grains avalanche & Brazil-nut separate
      for (let s = 0; s < 180; s++) {
        const x = 2 + grid.fastRandInt(WORLD_WIDTH - 4);
        const y = 2 + grid.fastRandInt(WORLD_HEIGHT - 6);
        const idx = y * WORLD_WIDTH + x;
        if (grid.frozenMask[idx] !== 0 || grid.rigidMask[idx] !== 0) continue;
        const st = this.registry.stateCode[grid.matId[idx]];
        if (st === 1) {
          grid.vx[idx] += phase * mag * 0.35;
          grid.vy[idx] -= Math.abs(phase) * 0.4;
          grid.markDirty(x, y);
        }
      }
    }
  }

  public endStep(grid: WorldGrid, pressure: PressureField, sound: SoundEngine): void {
    // Sample oscilloscope probes (#35) & update blast gauge (#31) cleanly
    if ((grid.tickCount & 1) === 0) {
      let probeFound = false;
      let vSum = 0;
      let tSum = 0;
      let probeCount = 0;

      const oscCode = 13;
      const blastCode = 12;
      const reg = this.registry;

      for (let y = 2; y < WORLD_HEIGHT - 2; y += 2) {
        const row = y * WORLD_WIDTH;
        for (let x = 2; x < WORLD_WIDTH - 2; x += 2) {
          const idx = row + x;
          const m = grid.matId[idx];
          if (m === 0) continue;
          const mc = reg.machineryCode[m];
          if (mc === oscCode) {
            probeFound = true;
            let localV = grid.charge[idx] / 255;
            if (x > 1 && grid.charge[idx - 1] > grid.charge[idx]) localV = grid.charge[idx - 1] / 255;
            if (x < WORLD_WIDTH - 2 && grid.charge[idx + 1] > localV * 255) localV = grid.charge[idx + 1] / 255;
            if (y > 1 && grid.charge[idx - WORLD_WIDTH] > localV * 255) localV = grid.charge[idx - WORLD_WIDTH] / 255;
            vSum += localV * 5.0;
            tSum += grid.temp[idx];
            probeCount++;
          } else if (mc === blastCode) {
            const p = Math.abs(pressure.samplePressureAt(x, y));
            const sh = pressure.sampleShockAt(x, y);
            if (p > this.blastPeakPressure) {
              this.blastPeakPressure = p;
              this.lastBlastTick = grid.tickCount;
            }
            if (sh > this.blastPeakShock) {
              this.blastPeakShock = sh;
              this.lastBlastTick = grid.tickCount;
            }
            grid.energy[idx] = Math.min(255, Math.round(Math.max(p * 6, sh * 10)));
            grid.markDirty(x, y);
          }
        }
      }

      if (probeFound && probeCount > 0) {
        this.oscilloscopeSamples.push({
          tick: grid.tickCount,
          voltage: vSum / probeCount,
          temp: tSum / probeCount,
        });
        if (this.oscilloscopeSamples.length > 96) {
          this.oscilloscopeSamples.shift();
        }
      }
    }

    sound.emitAmbient(this.activeFireCount, this.activeFluidFlowCount);
  }

  /**
   * Handles per-cell specialized subsystems inside SimulationEngine pass.
   * Returns true if the cell was transformed or moved and should skip default fallback kinematics.
   */
  public stepCell(
    grid: WorldGrid,
    pressure: PressureField,
    sound: SoundEngine,
    x: number,
    y: number,
    idx: number,
    m: number,
    pendingExplosions: Array<[number, number, number, number]>
  ): boolean {
    const reg = this.registry;
    const state = reg.stateCode[m];
    const mc = reg.machineryCode[m];

    if (m === this.ids.fire || m === this.ids.blueFlame) this.activeFireCount++;
    if (state === 2) this.activeFluidFlowCount++;
    if (m === this.ids.cloudVapor) this.cloudCount++;

    // 1. Acoustic Shockwave & Cavity Overpressure Rupture on Solid Walls (#5, #7)
    if (state === 0) {
      const sh = pressure.sampleShockAt(x, y);
      const localP = Math.abs(pressure.samplePressureAt(x, y));
      const isBrittle =
        m === this.ids.glass ||
        m === this.ids.borosilicate ||
        m === this.ids.ice ||
        m === this.ids.fluorite ||
        m === this.ids.quartz;

      if (isBrittle) {
        const thresh = m === this.ids.borosilicate ? 16 : m === this.ids.quartz ? 13 : 8.5;
        if ((sh > thresh || localP > thresh * 2.2) && grid.fastRand() < 0.45) {
          const debris = m === this.ids.ice ? this.ids.snow : this.ids.sand;
          grid.setCell(x, y, debris, grid.temp[idx]);
          const [wx, wy] = pressure.sampleWindAt(x, y);
          grid.vx[idx] = wx * 0.5 + (grid.fastRand() - 0.5) * 2.4;
          grid.vy[idx] = wy * 0.5 - 1.2;
          return true;
        }
      } else {
        const bRes = reg.blastRes[m];
        // Confined cave overpressure or intense shockwave fractures weak rock/brick/wood walls
        if (bRes > 0 && bRes < 7.5 && (localP > bRes * 9.5 || sh > bRes * 6.5)) {
          if (grid.fastRand() < 0.28) {
            const debris = reg.get(m).tags.includes('wood') || reg.get(m).tags.includes('organic')
              ? this.ids.ash
              : this.ids.sand;
            grid.setCell(x, y, debris, grid.temp[idx] + 45);
            const [wx, wy] = pressure.sampleWindAt(x, y);
            grid.vx[idx] = wx * 0.55 + (grid.fastRand() - 0.5) * 2.8;
            grid.vy[idx] = wy * 0.55 - 1.4;
            return true;
          }
        }
      }
    }

    // 2. Superheated Boiler Overpressure Rupture (#7)
    if (m === this.ids.steam && grid.temp[idx] > 145) {
      pressure.addImpulse(x, y, 4, 0.35);
      const localP = pressure.samplePressureAt(x, y);
      if (localP > 19) {
        // Fracture weak adjacent container wall (glass, brick, wood, stone)
        const dirs: Array<[number, number]> = [
          [x - 1, y],
          [x + 1, y],
          [x, y - 1],
          [x, y + 1],
        ];
        for (const [nx, ny] of dirs) {
          if (nx < 1 || nx >= WORLD_WIDTH - 1 || ny < 1 || ny >= WORLD_HEIGHT - 1) continue;
          const ni = ny * WORLD_WIDTH + nx;
          const nm = grid.matId[ni];
          if (nm !== 0 && reg.blastRes[nm] < 4.8 && grid.fastRand() < 0.08) {
            grid.setCell(nx, ny, this.ids.sand, grid.temp[ni] + 80);
            pressure.addShockwave(nx, ny, 14, 10);
            sound.playExplosion(3.0);
            break;
          }
        }
      }
    }

    // 3. Sub-pixel Ballistics & Neutrons / Bullet Slugs (#4, #9, #19)
    const isBullet = m === this.ids.bulletSlug;
    const isNeutron = m === this.ids.neutron;
    const vx = grid.vx[idx];
    const vy = grid.vy[idx];
    if (isBullet || isNeutron || Math.abs(vx) > 0.9 || Math.abs(vy) > 0.9) {
      if (this.stepBallisticCell(grid, pressure, sound, x, y, idx, m, isBullet, isNeutron, pendingExplosions)) {
        return true;
      }
    }

    // 4. Spontaneous Uranium Neutron Emission (#19)
    if (m === this.ids.uranium) {
      if (grid.fastRand() < 0.0045) {
        const ang = grid.fastRand() * Math.PI * 2;
        const tx = Math.round(x + Math.cos(ang));
        const ty = Math.round(y + Math.sin(ang));
        if (tx >= 1 && tx < WORLD_WIDTH - 1 && ty >= 1 && ty < WORLD_HEIGHT - 1) {
          const ti = ty * WORLD_WIDTH + tx;
          if (grid.matId[ti] === 0 && grid.rigidMask[ti] === 0) {
            grid.setCell(tx, ty, this.ids.neutron, grid.temp[idx] + 35);
            grid.vx[ti] = Math.cos(ang) * 3.4;
            grid.vy[ti] = Math.sin(ang) * 3.4;
            grid.markDirty(tx, ty);
          }
        }
      }
      // Moderate heat buildup in dense clusters
      if (grid.temp[idx] > 420 && grid.fastRand() < 0.02 && y > 0 && grid.matId[idx - WORLD_WIDTH] === this.ids.water) {
        grid.setCell(x, y - 1, this.ids.steam, 125);
      }
    }

    // 5. Industrial Machinery & Digital Logic Gates (#18, #28-#35)
    if (mc > 0) {
      if (this.stepMachinery(grid, pressure, sound, x, y, idx, m, mc)) {
        return true;
      }
    }

    // 6. Capillary Porous Wicking (#2)
    if (reg.isPorous[m]) {
      this.stepCapillary(grid, x, y, idx, m);
    }

    // 7. Fluid Chemistry: pH Diffusion, Litmus, Distillation, Electroplating, CO2 Liquefaction, Slag (#11-#17)
    if (state === 2) {
      this.stepFluidChemistry(grid, pressure, sound, x, y, idx, m);
    }

    // 8. Hydrologic Clouds & Condensation (#21)
    if (m === this.ids.cloudVapor) {
      return this.stepCloudVapor(grid, pressure, x, y, idx);
    }
    if ((m === this.ids.steam || m === this.ids.mist) && y < 86 && grid.temp[idx] < 105 && grid.fastRand() < 0.04) {
      grid.setCell(x, y, this.ids.cloudVapor, 12);
      return true;
    }

    // 9. Carbon Dioxide Phase Pressure Condensation (#16)
    if (m === this.ids.co2) {
      const p = pressure.samplePressureAt(x, y);
      if (p > 10 && grid.temp[idx] < 32 && grid.fastRand() < 0.14) {
        grid.setCell(x, y, this.ids.liquidCo2, Math.min(grid.temp[idx], -15));
        return true;
      }
    } else if (m === this.ids.liquidCo2) {
      const p = pressure.samplePressureAt(x, y);
      if (p < 4 && grid.temp[idx] > 8 && grid.fastRand() < 0.08) {
        grid.setCell(x, y, this.ids.co2, -32);
        pressure.addImpulse(x, y, 5, 1.8);
        return true;
      }
    }

    // 10. Molten Metallurgy Oxidation & Buoyant Slag (#12, #17)
    if ((m === this.ids.moltenAluminum || m === this.ids.moltenIron || m === this.ids.moltenSteel) && y > 0) {
      if (grid.matId[idx - WORLD_WIDTH] === 0 && grid.temp[idx] > 760 && grid.fastRand() < 0.004) {
        const slagType = m === this.ids.moltenAluminum ? this.ids.aluminaSlag : this.ids.slag;
        grid.setCell(x, y - 1, slagType, grid.temp[idx] * 0.9);
      }
    }

    // 11. Karst Stalactite Growth (#24)
    if (m === this.ids.water && y > 0 && y < WORLD_HEIGHT - 2) {
      const aboveM = grid.matId[idx - WORLD_WIDTH];
      if ((aboveM === this.ids.limestone || aboveM === this.ids.calcite) && grid.matId[idx + WORLD_WIDTH] === 0) {
        if (grid.fastRand() < 0.0025) {
          grid.setCell(x, y, this.ids.calcite, grid.temp[idx]);
          return true;
        }
      }
    }

    // 12. Living Plant Biology, Root Hydrotropism & Ash Soil Fertilization (#25, #26)
    if (
      m === this.ids.root ||
      m === this.ids.seed ||
      m === this.ids.grass ||
      m === this.ids.vine ||
      m === this.ids.leaf ||
      m === this.ids.moss ||
      m === this.ids.algae
    ) {
      if (this.stepBiology(grid, x, y, idx, m)) {
        return true;
      }
    }
    if (m === this.ids.ash && y < WORLD_HEIGHT - 1 && (grid.matId[idx + WORLD_WIDTH] === this.ids.dirt || grid.matId[idx + WORLD_WIDTH] === this.ids.soil) && grid.fastRand() < 0.04) {
      grid.setCell(x, y + 1, this.ids.humus, grid.temp[idx]);
      grid.setCell(x, y, 0, grid.temp[idx]);
      return true;
    }

    // 13. Thermal Convection Inside Fluids & Gases (#3)
    if (state >= 2 && y > 0 && y < WORLD_HEIGHT - 1) {
      const upIdx = idx - WORLD_WIDTH;
      if (grid.rigidMask[upIdx] === 0 && grid.frozenMask[upIdx] === 0 && grid.matId[upIdx] === m) {
        if (grid.temp[idx] > grid.temp[upIdx] + 22 && grid.fastRand() < 0.35) {
          grid.swapCells(idx, x, y, upIdx, x, y - 1);
          return true;
        }
      }
    }

    // 14. Granular Brazil-Nut Segregation (#10) & Aeolian Wind Saltation (#22)
    if (state === 1) {
      if (y < WORLD_HEIGHT - 1) {
        const belowIdx = idx + WORLD_WIDTH;
        const bm = grid.matId[belowIdx];
        if (
          bm !== 0 &&
          grid.rigidMask[belowIdx] === 0 &&
          grid.frozenMask[belowIdx] === 0 &&
          reg.stateCode[bm] === 1 &&
          reg.grainSize[m] < reg.grainSize[bm]
        ) {
          const agitated =
            this.earthquakeActiveTicks > 0 ||
            Math.abs(grid.vx[idx]) > 0.25 ||
            Math.abs(grid.vy[belowIdx]) > 0.1;
          if (agitated && grid.fastRand() < 0.38) {
            grid.swapCells(idx, x, y, belowIdx, x, y + 1);
            return true;
          }
        }
      }
      if (y > 0 && grid.matId[idx - WORLD_WIDTH] === 0) {
        const [wx] = pressure.sampleWindAt(x, y);
        if (Math.abs(wx) > 1.75 && grid.fastRand() < 0.24) {
          const hopX = x + (wx > 0 ? 1 : -1);
          const hopY = y - 1;
          if (hopX >= 1 && hopX < WORLD_WIDTH - 1) {
            const hi = hopY * WORLD_WIDTH + hopX;
            if (grid.matId[hi] === 0 && grid.rigidMask[hi] === 0) {
              grid.vx[idx] = wx * 0.45;
              grid.vy[idx] = -0.85;
              grid.swapCells(idx, x, y, hi, hopX, hopY);
              return true;
            }
          }
        }
      }
    }

    return false;
  }

  private stepBallisticCell(
    grid: WorldGrid,
    pressure: PressureField,
    sound: SoundEngine,
    x: number,
    y: number,
    idx: number,
    _m: number,
    isBullet: boolean,
    isNeutron: boolean,
    _pendingExplosions: Array<[number, number, number, number]>
  ): boolean {
    const reg = this.registry;
    let vx = grid.vx[idx];
    let vy = grid.vy[idx];

    if (isBullet) {
      if (Math.hypot(vx, vy) < 0.35) {
        // Unfired placed bullet drops slightly under gravity like heavy lead
        vy += 0.14;
      } else {
        vy += 0.04;
      }
    } else if (!isNeutron) {
      vy += 0.12;
      vx *= 0.97;
      vy *= 0.97;
    }

    const speed = Math.hypot(vx, vy);
    if (speed < 0.28) {
      grid.vx[idx] = 0;
      grid.vy[idx] = 0;
      return false;
    }

    const steps = Math.max(1, Math.min(5, Math.ceil(speed)));
    let cx = x;
    let cy = y;
    let cIdx = idx;

    for (let s = 0; s < steps; s++) {
      const nx = Math.round(cx + vx / steps);
      const ny = Math.round(cy + vy / steps);
      if (nx < 1 || nx >= WORLD_WIDTH - 1 || ny < 1 || ny >= WORLD_HEIGHT - 1) {
        if (isNeutron) {
          grid.setCell(cx, cy, 0);
          return true;
        }
        vx = -vx * 0.45;
        vy = 0;
        break;
      }

      const ni = ny * WORLD_WIDTH + nx;
      if (ni === cIdx) continue;
      const hitM = grid.matId[ni];

      if (hitM === 0 || reg.stateCode[hitM] >= 3) {
        grid.swapCells(cIdx, cx, cy, ni, nx, ny);
        cx = nx;
        cy = ny;
        cIdx = ni;
        continue;
      }

      if (isNeutron) {
        if (hitM === this.ids.controlRod) {
          grid.setCell(cx, cy, 0);
          return true;
        }
        if (hitM === this.ids.uranium) {
          // Nuclear Fission chain reaction! (#19)
          this.fissionEvents++;
          grid.temp[ni] = Math.min(3400, grid.temp[ni] + 920);
          grid.temp[cIdx] = Math.min(3400, grid.temp[cIdx] + 650);
          grid.energy[ni] = 255;
          grid.markDirty(nx, ny);
          pressure.addImpulse(nx, ny, 10, 4.5);
          pressure.addShockwave(nx, ny, 12, 4.5);
          sound.playGeiger();
          this.recordReaction('²³⁵U(n,f) Fission Chain Heat + Neutrons', grid.tickCount);

          // Spawn 2 secondary fast neutrons outward
          let spawned = 0;
          for (let k = 0; k < 6 && spawned < 2; k++) {
            const ang = grid.fastRand() * Math.PI * 2;
            const sx = nx + Math.round(Math.cos(ang) * 2);
            const sy = ny + Math.round(Math.sin(ang) * 2);
            if (sx >= 1 && sx < WORLD_WIDTH - 1 && sy >= 1 && sy < WORLD_HEIGHT - 1) {
              const si = sy * WORLD_WIDTH + sx;
              if (grid.matId[si] === 0 && grid.rigidMask[si] === 0) {
                grid.setCell(sx, sy, this.ids.neutron, 420);
                grid.vx[si] = Math.cos(ang) * 3.6;
                grid.vy[si] = Math.sin(ang) * 3.6;
                spawned++;
              }
            }
          }
          grid.setCell(cx, cy, 0);
          return true;
        }
        if (hitM === this.ids.water || hitM === this.ids.graphite) {
          // Neutron moderator slows velocity slightly & transfers heat
          vx *= 0.85;
          vy *= 0.85;
          grid.temp[ni] += 22;
          grid.markDirty(nx, ny);
        }
        // Reflect slightly off dense shielding (lead)
        if (hitM === this.ids.lead) {
          vx = -vx * 0.4;
          vy = -vy * 0.4;
        }
        break;
      }

      // Bullet / heavy debris kinetic penetration & friction sparks (#4, #9)
      if (isBullet && speed > 1.9 && reg.blastRes[hitM] < 5.2 && grid.rigidMask[ni] === 0) {
        grid.setCell(nx, ny, hitM === this.ids.glass ? this.ids.sand : 0, grid.temp[ni] + 140);
        grid.swapCells(cIdx, cx, cy, ni, nx, ny);
        cx = nx;
        cy = ny;
        cIdx = ni;
        vx *= 0.62;
        vy *= 0.62;
        continue;
      }

      // High-hardness ricochet emits friction sparks!
      if (speed > 1.4 && reg.blastRes[hitM] >= 5.2) {
        grid.temp[ni] = Math.min(2600, grid.temp[ni] + 190);
        grid.markDirty(nx, ny);
        if (cy > 1 && grid.matId[cIdx - WORLD_WIDTH] === 0 && grid.fastRand() < 0.7) {
          grid.setCell(cx, cy - 1, this.ids.arcSpark, 1900);
        }
        sound.playSpark();
      }
      vx = -vx * 0.42;
      vy = -vy * 0.25;
      break;
    }

    grid.vx[cIdx] = vx;
    grid.vy[cIdx] = vy;
    grid.markDirty(cx, cy);
    return isNeutron || cx !== x || cy !== y;
  }

  private stepMachinery(
    grid: WorldGrid,
    pressure: PressureField,
    sound: SoundEngine,
    x: number,
    y: number,
    idx: number,
    _m: number,
    mc: number
  ): boolean {
    const reg = this.registry;

    // 1 & 2: Conveyor Right / Left (#28)
    if (mc === 1 || mc === 2) {
      grid.markDirty(x, y);
      if ((grid.tickCount & 1) === 0 && y > 0) {
        const dir = mc === 1 ? 1 : -1;
        const aboveIdx = idx - WORLD_WIDTH;
        const am = grid.matId[aboveIdx];
        if (am !== 0 && reg.stateCode[am] > 0 && reg.machineryCode[am] === 0 && grid.rigidMask[aboveIdx] === 0) {
          const tx = x + dir;
          if (tx >= 0 && tx < WORLD_WIDTH) {
            const targetIdx = (y - 1) * WORLD_WIDTH + tx;
            if (grid.matId[targetIdx] === 0 && grid.rigidMask[targetIdx] === 0) {
              grid.swapCells(aboveIdx, x, y - 1, targetIdx, tx, y - 1);
            }
          }
        }
      }
      return false;
    }

    // 3: Hydraulic Piston (#29)
    if (mc === 3 && y > 2) {
      grid.markDirty(x, y);
      // Hydraulic accumulator hold: pulsed DC keeps the ram pressurised for ~8 ticks,
      // so the arm doesn't strobe during the conductor's refractory cooldown.
      if (grid.charge[idx] >= 115) grid.energy[idx] = 8;
      else if (grid.energy[idx] > 0) grid.energy[idx]--;
      const powered = grid.charge[idx] >= 115 || grid.energy[idx] > 0;
      if (powered) {
        // Extend up to 7 cells upward with piston_arm
        for (let h = 1; h <= 7; h++) {
          const py = y - h;
          if (py < 1) break;
          const pi = py * WORLD_WIDTH + x;
          const pm = grid.matId[pi];
          if (pm === this.ids.pistonArm) continue;
          if (pm === 0 || reg.stateCode[pm] >= 2) {
            if (pm !== 0 && py > 1 && grid.matId[pi - WORLD_WIDTH] === 0) {
              grid.swapCells(pi, x, py, pi - WORLD_WIDTH, x, py - 1);
            }
            grid.setCell(x, py, this.ids.pistonArm, grid.temp[idx]);
          } else if (reg.stateCode[pm] === 1 && py > 1 && grid.matId[pi - WORLD_WIDTH] === 0) {
            grid.swapCells(pi, x, py, pi - WORLD_WIDTH, x, py - 1);
            grid.setCell(x, py, this.ids.pistonArm, grid.temp[idx]);
          }
          break;
        }
      } else {
        // Retract highest connected piston_arm
        for (let h = 7; h >= 1; h--) {
          const py = y - h;
          if (py < 0) continue;
          const pi = py * WORLD_WIDTH + x;
          if (grid.matId[pi] === this.ids.pistonArm) {
            grid.setCell(x, py, 0, grid.temp[idx]);
            break;
          }
        }
      }
      return false;
    }

    // 5: Fluid Pump (#30) - pumps liquids upward/sideways through ducts
    if (mc === 5 && y > 1 && y < WORLD_HEIGHT - 1) {
      grid.markDirty(x, y);
      const srcCoords: Array<[number, number]> = [
        [x, y + 1],
        [x - 1, y],
        [x + 1, y],
      ];
      for (const [sx, sy] of srcCoords) {
        if (sx < 0 || sx >= WORLD_WIDTH) continue;
        const si = sy * WORLD_WIDTH + sx;
        const sm = grid.matId[si];
        if (sm !== 0 && reg.stateCode[sm] === 2) {
          // Push above pump (searching up to 5 px up)
          for (let up = 1; up <= 5; up++) {
            const uy = y - up;
            if (uy < 1) break;
            const ui = uy * WORLD_WIDTH + x;
            if (grid.matId[ui] === 0 && grid.rigidMask[ui] === 0) {
              grid.swapCells(si, sx, sy, ui, x, uy);
              pressure.addImpulse(x, uy, 4, 1.2, 0, -1.6);
              break;
            }
          }
          break;
        }
      }
      return false;
    }

    // 6 & 7: Permanent Magnet & Electromagnet (#33)
    if (mc === 6 || (mc === 7 && grid.charge[idx] >= 90)) {
      if (((grid.tickCount + x + y) & 1) === 0) {
        grid.markDirty(x, y);
        const rad = mc === 7 ? 14 : 10;
        for (let s = 0; s < 14; s++) {
          const dx = grid.fastRandInt(rad * 2 + 1) - rad;
          const dy = grid.fastRandInt(rad * 2 + 1) - rad;
          const tx = x + dx;
          const ty = y + dy;
          if (tx < 1 || tx >= WORLD_WIDTH - 1 || ty < 1 || ty >= WORLD_HEIGHT - 1) continue;
          const ti = ty * WORLD_WIDTH + tx;
          const tm = grid.matId[ti];
          if (tm !== 0 && reg.isFerromagnetic[tm] && reg.stateCode[tm] === 1 && grid.rigidMask[ti] === 0) {
            const stepX = tx < x ? 1 : tx > x ? -1 : 0;
            const stepY = ty < y ? 1 : ty > y ? -1 : 0;
            const nx = tx + stepX;
            const ny = ty + stepY;
            const ni = ny * WORLD_WIDTH + nx;
            if (grid.matId[ni] === 0 && grid.rigidMask[ni] === 0) {
              grid.swapCells(ti, tx, ty, ni, nx, ny);
            }
          }
        }
      }
      return false;
    }

    // 8: Fire Sprinkler Valve (#18)
    if (mc === 8 && y < WORLD_HEIGHT - 2) {
      grid.markDirty(x, y);
      let triggered = grid.charge[idx] >= 115;
      if (!triggered) {
        for (let s = 0; s < 8; s++) {
          const sx = x + (grid.fastRandInt(21) - 10);
          const sy = y + grid.fastRandInt(22);
          if (sx < 0 || sx >= WORLD_WIDTH || sy < 0 || sy >= WORLD_HEIGHT) continue;
          const si = sy * WORLD_WIDTH + sx;
          if (grid.temp[si] > 95 || reg.isIgnitingSource[grid.matId[si]]) {
            triggered = true;
            break;
          }
        }
      }
      if (triggered && grid.fastRand() < 0.55) {
        const dx = grid.fastRandInt(3) - 1;
        const tx = Math.max(1, Math.min(WORLD_WIDTH - 2, x + dx));
        const ty = y + 1;
        const ti = ty * WORLD_WIDTH + tx;
        if (grid.matId[ti] === 0 && grid.rigidMask[ti] === 0) {
          grid.setCell(tx, ty, this.ids.water, 16);
          grid.vy[ti] = 1.4;
        }
      }
      return false;
    }

    // 11: Capacitor Cell (#28/#35) - energy buffer
    if (mc === 11) {
      grid.markDirty(x, y);
      if (grid.charge[idx] >= 115) {
        grid.energy[idx] = Math.min(255, grid.energy[idx] + 32);
      } else if (grid.energy[idx] > 8) {
        grid.energy[idx] -= 4;
        grid.charge[idx] = 240;
      }
      return false;
    }

    // 14..18: Digital Logic Gates (AND, OR, NOT, XOR, LATCH) (#32)
    if (mc >= 14 && mc <= 18) {
      grid.markDirty(x, y);
      // Sample distinct cardinal input clusters (avoiding right output)
      const isChargedNear = (cx: number, cy: number): boolean => {
        for (let oy = -2; oy <= 2; oy++) {
          for (let ox = -2; ox <= 2; ox++) {
            const px = cx + ox;
            const py = cy + oy;
            if (px < 0 || px >= WORLD_WIDTH || py < 0 || py >= WORLD_HEIGHT) continue;
            const pi = py * WORLD_WIDTH + px;
            const pm = grid.matId[pi];
            if (pm !== 0 && reg.machineryCode[pm] !== mc && grid.charge[pi] >= 115) {
              return true;
            }
          }
        }
        return false;
      };

      const inLeft = isChargedNear(x - 3, y);
      const inUp = isChargedNear(x, y - 3);
      const inDown = isChargedNear(x, y + 3);
      const inputA = inLeft || inUp;
      const inputB = inDown || (inLeft && inUp);

      let high = false;
      if (mc === 14) high = (inUp ? 1 : 0) + (inDown ? 1 : 0) + (inLeft ? 1 : 0) >= 2; // AND
      else if (mc === 15) high = inLeft || inUp || inDown; // OR
      else if (mc === 16) high = !(inLeft || inUp || inDown); // NOT
      else if (mc === 17) {
        const count = (inLeft ? 1 : 0) + (inUp ? 1 : 0) + (inDown ? 1 : 0);
        high = count === 1 || (inputA !== inputB);
      } else if (mc === 18) {
        // SR Latch: Top/Left sets, Bottom resets
        if (inUp || inLeft) grid.energy[idx] = 1;
        else if (inDown) grid.energy[idx] = 0;
        high = grid.energy[idx] === 1;
      }

      grid.charge[idx] = high ? 255 : 0;
      if (high) {
        // Drive right-hand output conductor directly without letting gate bleed back left
        for (let ox = 1; ox <= 3; ox++) {
          const rx = x + ox;
          if (rx >= WORLD_WIDTH) break;
          const ri = y * WORLD_WIDTH + rx;
          const rm = grid.matId[ri];
          if (rm !== 0 && reg.elecCond[rm] > 0.15 && reg.machineryCode[rm] !== mc) {
            grid.charge[ri] = 250;
            grid.markDirty(rx, y);
            break;
          }
        }
      }
      return false;
    }

    void sound;
    return false;
  }

  private stepCapillary(grid: WorldGrid, x: number, y: number, idx: number, m: number): void {
    const dirs: Array<[number, number]> = [
      [x, y + 1],
      [x - 1, y],
      [x + 1, y],
      [x, y - 1],
    ];

    let maxNeighborMoisture = 0;
    for (const [nx, ny] of dirs) {
      if (nx < 0 || nx >= WORLD_WIDTH || ny < 0 || ny >= WORLD_HEIGHT) continue;
      const ni = ny * WORLD_WIDTH + nx;
      const nm = grid.matId[ni];
      if (nm === this.ids.water || nm === this.ids.saltwater || nm === this.ids.litmus) {
        grid.energy[idx] = Math.min(255, grid.energy[idx] + 85);
        if (m === this.ids.spongeRock && grid.fastRand() < 0.04) {
          grid.setCell(nx, ny, 0, grid.temp[ni]);
        }
        grid.markDirty(x, y);
      } else if (this.registry.isPorous[nm] && grid.energy[ni] > maxNeighborMoisture) {
        maxNeighborMoisture = grid.energy[ni];
      }
    }

    if (maxNeighborMoisture > grid.energy[idx] + 16) {
      grid.energy[idx] = Math.min(255, grid.energy[idx] + Math.round((maxNeighborMoisture - grid.energy[idx]) * 0.28));
      grid.markDirty(x, y);
    }

    // Hydrate saturated organic porous materials into wet equivalents
    if (grid.energy[idx] > 180 && grid.fastRand() < 0.05) {
      if (m === this.ids.dirt) grid.setCell(x, y, this.ids.mud, grid.temp[idx]);
      else if (m === this.ids.cloth) grid.setCell(x, y, this.ids.wetCloth, grid.temp[idx]);
      else if (m === this.ids.oakWood) grid.setCell(x, y, this.ids.wetWood, grid.temp[idx]);
      else if (m === this.ids.sand) grid.setCell(x, y, this.ids.wetSand, grid.temp[idx]);
    }
  }

  private stepFluidChemistry(
    grid: WorldGrid,
    _pressure: PressureField,
    sound: SoundEngine,
    x: number,
    y: number,
    idx: number,
    m: number
  ): void {
    const reg = this.registry;

    // 1. pH Equilibrium Diffusion (#11) & Litmus Coloring
    // Runs every visit (not parity-gated) so settled, sleeping liquids still equilibrate:
    // any change re-wakes this cell and its neighbours until pH converges.
    if (x > 0 && x < WORLD_WIDTH - 1 && y > 0 && y < WORLD_HEIGHT - 1) {
      const neighbors = [idx - 1, idx + 1, idx - WORLD_WIDTH, idx + WORLD_WIDTH];
      let sumPh = grid.ph[idx];
      let cnt = 1;
      for (const ni of neighbors) {
        const nm = grid.matId[ni];
        // Liquids mix; soluble acidic/alkaline powders (e.g. lye, quicklime) dissolve into adjacent liquid.
        if (nm !== 0 && (reg.stateCode[nm] === 2 || (reg.stateCode[nm] === 1 && reg.defaultPh[nm] !== 70))) {
          sumPh += grid.ph[ni];
          cnt++;
        }
      }
      if (cnt > 1) {
        const avg = Math.round(sumPh / cnt);
        if (avg !== grid.ph[idx]) {
          grid.ph[idx] = avg;
          grid.markDirty(x, y);
          grid.markDirty(x - 1, y);
          grid.markDirty(x + 1, y);
          grid.markDirty(x, y - 1);
          grid.markDirty(x, y + 1);
        }
      }
      if (m === this.ids.litmus) {
        // Store 0..255 scaled pH into energy for custom shader visualization
        grid.energy[idx] = Math.max(0, Math.min(255, Math.round((grid.ph[idx] / 140) * 255)));
      }
    }

    // 2. Crude / Heavy Oil Fractional Distillation (#13)
    if ((m === this.ids.crudeOil || m === this.ids.heavyOil) && grid.temp[idx] > 165) {
      if (y > 40 && grid.temp[idx] < 245 && grid.fastRand() < 0.03) {
        grid.setCell(x, y, this.ids.diesel, grid.temp[idx] - 12);
        this.recordReaction('Crude Fractional Distillation → Diesel', grid.tickCount);
      } else if (y < 180 && grid.temp[idx] > 245 && grid.fastRand() < 0.025) {
        grid.setCell(x, y, this.ids.gasoline, grid.temp[idx] - 25);
        this.recordReaction('Crude Cracking → Gasoline Fraction', grid.tickCount);
      }
    }

    // 3. Copper Sulfate Electroplating on Iron/Steel (#15)
    if (m === this.ids.copperSulfate) {
      const rate = grid.charge[idx] >= 64 ? 0.14 : 0.018;
      if (grid.fastRand() < rate) {
        const dirs = [idx - 1, idx + 1, idx + WORLD_WIDTH, idx - WORLD_WIDTH];
        for (const ni of dirs) {
          if (ni < 0 || ni >= grid.size) continue;
          const nm = grid.matId[ni];
          if (nm === this.ids.iron || nm === this.ids.steel) {
            const nx = ni % WORLD_WIDTH;
            const ny = (ni / WORLD_WIDTH) | 0;
            grid.setCell(x, y, this.ids.copper, grid.temp[idx] + 8);
            this.recordReaction('CuSO₄ + Fe → Cu Electroplate + Fe²⁺', grid.tickCount);
            sound.playFizz();
            grid.markDirty(nx, ny);
            break;
          }
        }
      }
    }
  }

  private stepCloudVapor(
    grid: WorldGrid,
    pressure: PressureField,
    x: number,
    y: number,
    idx: number
  ): boolean {
    const [wx] = pressure.sampleWindAt(x, y);
    const windDx = Math.abs(wx) > 0.25 ? (wx > 0 ? 1 : -1) : (grid.tickCount & 7) === 0 ? 1 : 0;

    // Coalesce into a raindrop while conserving mass (consumes the cloud vapor cell itself!)
    if (grid.fastRand() < 0.0045 && y < WORLD_HEIGHT - 2) {
      grid.setCell(x, y, this.ids.water, 12);
      return true;
    }

    // Keep clouds suspended gently in upper bands
    if (y > 110 && grid.fastRand() < 0.12 && grid.matId[idx - WORLD_WIDTH] === 0) {
      grid.swapCells(idx, x, y, idx - WORLD_WIDTH, x, y - 1);
      return true;
    }

    const tx = x + windDx;
    if (tx >= 1 && tx < WORLD_WIDTH - 1 && grid.fastRand() < 0.25) {
      const ti = y * WORLD_WIDTH + tx;
      if (grid.matId[ti] === 0 && grid.rigidMask[ti] === 0) {
        grid.swapCells(idx, x, y, ti, tx, y);
        return true;
      }
    }
    return false;
  }

  private isSoilLike(m: number): boolean {
    return (
      m === this.ids.dirt ||
      m === this.ids.soil ||
      m === this.ids.humus ||
      m === this.ids.mud
    );
  }

  private stepBiology(grid: WorldGrid, x: number, y: number, idx: number, m: number): boolean {
    const t = grid.temp[idx];

    // Thermal dehydration / heat death for living flora
    if (m === this.ids.algae) {
      if (t > 55 && grid.fastRand() < 0.08) {
        grid.setCell(x, y, this.ids.water, t);
        return true;
      }
      // Sunlit surface-only algal division (stops when deep or locally crowded — never solidifies an entire ocean)
      if (t >= 8 && t <= 38 && y > 3 && grid.fastRand() < 0.012) {
        let nearSurface = false;
        for (let dy = 1; dy <= 3; dy++) {
          if (grid.matId[(y - dy) * WORLD_WIDTH + x] === 0) {
            nearSurface = true;
            break;
          }
        }
        if (nearSurface) {
          const dir = grid.fastRand() < 0.5 ? 1 : -1;
          const nx = x + dir;
          if (nx >= 1 && nx < WORLD_WIDTH - 1) {
            const ni = y * WORLD_WIDTH + nx;
            if (grid.matId[ni] === this.ids.water && grid.rigidMask[ni] === 0) {
              // Require open water nearby so algae forms realistic floating mats rather than solid blocks
              const farX = nx + dir;
              if (farX >= 1 && farX < WORLD_WIDTH - 1 && grid.matId[y * WORLD_WIDTH + farX] === this.ids.water) {
                grid.setCell(nx, y, this.ids.algae, t);
              }
            }
          }
        }
      }
      return false; // algae still floats/flows via liquid kinematics
    }

    if (m !== this.ids.seed && t > 68 && grid.fastRand() < 0.06) {
      grid.setCell(x, y, this.ids.dryLeaf, t);
      return true;
    }

    if (m === this.ids.root) {
      this.stepRoot(grid, x, y, idx);
      return true;
    }

    // Seed germination: requires temperate range (4..42°C), soil below, AND moisture
    if (m === this.ids.seed) {
      if (t >= 4 && t <= 42 && y > 1 && y < WORLD_HEIGHT - 1) {
        const belowIdx = idx + WORLD_WIDTH;
        const belowM = grid.matId[belowIdx];
        if (this.isSoilLike(belowM)) {
          const hasMoisture =
            belowM === this.ids.mud ||
            belowM === this.ids.humus ||
            grid.energy[belowIdx] > 15 ||
            (x > 0 && grid.matId[idx - 1] === this.ids.water) ||
            (x < WORLD_WIDTH - 1 && grid.matId[idx + 1] === this.ids.water) ||
            grid.matId[idx - WORLD_WIDTH] === this.ids.water;
          if (hasMoisture) {
            grid.markDirty(x, y);
            if (grid.fastRand() < 0.04) {
              // Consume seed into sprout and send root into soil below
              grid.setCell(x, y, this.ids.vine, t);
              grid.setCell(x, y + 1, this.ids.root, t);
              return true;
            }
          }
        }
      }
      return false; // ungerminated seed still falls as a powder
    }

    // Grass / Vine / Moss: bounded growth into air when hydrated (never converts lakes into solid plant blocks!)
    if (t < 4 || t > 42 || y < 2 || y >= WORLD_HEIGHT - 2 || x < 1 || x >= WORLD_WIDTH - 1) {
      return false;
    }

    if (m === this.ids.grass) {
      // Absorb adjacent water droplet to fuel bounded turf growth on soil
      const dirs: Array<[number, number]> = [[x, y - 1], [x - 1, y], [x + 1, y]];
      for (const [wx, wy] of dirs) {
        const wi = wy * WORLD_WIDTH + wx;
        if (grid.matId[wi] === this.ids.water && grid.fastRand() < 0.04) {
          grid.setCell(wx, wy, 0, t); // consume water
          // Grow at most 3 px above soil, or spread horizontally onto adjacent bare soil
          let soilBelow = false;
          for (let d = 1; d <= 3 && y + d < WORLD_HEIGHT; d++) {
            const bm = grid.matId[(y + d) * WORLD_WIDTH + x];
            if (this.isSoilLike(bm)) {
              soilBelow = true;
              break;
            }
            if (bm !== this.ids.grass) break;
          }
          if (soilBelow && grid.matId[idx - WORLD_WIDTH] === 0 && grid.fastRand() < 0.45) {
            grid.setCell(x, y - 1, this.ids.grass, t);
          } else {
            const sx = x + (grid.fastRand() < 0.5 ? 1 : -1);
            if (sx >= 1 && sx < WORLD_WIDTH - 1) {
              const si = y * WORLD_WIDTH + sx;
              if (grid.matId[si] === 0 && this.isSoilLike(grid.matId[si + WORLD_WIDTH])) {
                grid.setCell(sx, y, this.ids.grass, t);
              }
            }
          }
          return true;
        }
      }
      return false;
    }

    if (m === this.ids.vine) {
      // Vine consumes adjacent water and grows upward/outward into air (max energy/length cap = 10)
      const dirs: Array<[number, number]> = [[x, y - 1], [x - 1, y], [x + 1, y], [x, y + 1]];
      for (const [wx, wy] of dirs) {
        const wi = wy * WORLD_WIDTH + wx;
        if (grid.matId[wi] === this.ids.water && grid.fastRand() < 0.05) {
          grid.setCell(wx, wy, 0, t);
          if (grid.energy[idx] < 10) {
            const gx = x + (grid.fastRandInt(3) - 1);
            const gy = y - 1;
            if (gx >= 1 && gx < WORLD_WIDTH - 1 && gy >= 1) {
              const gi = gy * WORLD_WIDTH + gx;
              if (grid.matId[gi] === 0 && grid.rigidMask[gi] === 0) {
                const isTip = grid.energy[idx] >= 6 && grid.fastRand() < 0.45;
                grid.setCell(gx, gy, isTip ? this.ids.leaf : this.ids.vine, t);
                grid.energy[gi] = grid.energy[idx] + 1;
                grid.energy[idx]++;
              }
            }
          }
          return true;
        }
      }
      return false;
    }

    if (m === this.ids.moss && t <= 35) {
      // Moss only colonizes damp solid surfaces (stone/limestone/wood/bark) facing air, never open water
      const dirs: Array<[number, number]> = [[x, y - 1], [x - 1, y], [x + 1, y], [x, y + 1]];
      for (const [wx, wy] of dirs) {
        const wi = wy * WORLD_WIDTH + wx;
        if (grid.matId[wi] === this.ids.water && grid.fastRand() < 0.03) {
          grid.setCell(wx, wy, 0, t);
          const ox = x + (grid.fastRandInt(3) - 1);
          const oy = y + (grid.fastRandInt(3) - 1);
          if (ox >= 1 && ox < WORLD_WIDTH - 1 && oy >= 1 && oy < WORLD_HEIGHT - 1) {
            const oi = oy * WORLD_WIDTH + ox;
            if (grid.matId[oi] === 0) {
              // Must touch a solid substrate
              const touchesSubstrate =
                grid.matId[oi + WORLD_WIDTH] === this.ids.stone ||
                grid.matId[oi + WORLD_WIDTH] === this.ids.limestone ||
                grid.matId[oi + WORLD_WIDTH] === this.ids.oakWood ||
                grid.matId[oi + WORLD_WIDTH] === this.ids.pineWood ||
                grid.matId[oi + WORLD_WIDTH] === this.ids.bark ||
                grid.matId[oi - 1] === this.ids.stone ||
                grid.matId[oi + 1] === this.ids.stone;
              if (touchesSubstrate) {
                grid.setCell(ox, oy, this.ids.moss, t);
              }
            }
          }
          return true;
        }
      }
    }

    return false;
  }

  private stepRoot(grid: WorldGrid, x: number, y: number, idx: number): void {
    const t = grid.temp[idx];
    if (t < 2 || t > 45 || grid.energy[idx] >= 5) return;

    // Keep active growing root tips awake until they reach maturity
    if (grid.fastRand() > 0.035) {
      if ((grid.tickCount & 3) === 0) grid.markDirty(x, y);
      return;
    }

    // Grow toward groundwater inside subterranean soil/dirt/humus/mud/wet_sand (never through empty air!)
    let bestDx = 0;
    let bestDy = 1;
    let foundWater = false;
    for (let sy = 1; sy <= 10 && !foundWater; sy++) {
      for (let sx = -6; sx <= 6; sx++) {
        const px = x + sx;
        const py = y + sy;
        if (px < 1 || px >= WORLD_WIDTH - 1 || py >= WORLD_HEIGHT - 1) continue;
        const pm = grid.matId[py * WORLD_WIDTH + px];
        if (pm === this.ids.water || pm === this.ids.wetSand || pm === this.ids.mud) {
          bestDx = sx === 0 ? 0 : sx > 0 ? 1 : -1;
          bestDy = 1;
          foundWater = true;
          break;
        }
      }
    }

    const tx = x + bestDx;
    const ty = y + bestDy;
    if (tx >= 1 && tx < WORLD_WIDTH - 1 && ty >= 1 && ty < WORLD_HEIGHT - 1) {
      const ti = ty * WORLD_WIDTH + tx;
      const tm = grid.matId[ti];
      if (this.isSoilLike(tm) || tm === this.ids.wetSand) {
        grid.energy[idx]++;
        grid.setCell(tx, ty, this.ids.root, t);
        grid.energy[ti] = grid.energy[idx];
      }
    }
  }
}
