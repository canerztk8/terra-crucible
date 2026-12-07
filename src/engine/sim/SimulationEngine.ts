import { ElementRegistry, defaultRegistry } from '../elements/registry';
import { PressureField } from './PressureField';
import { RigidBodyBridge } from './RigidBodyBridge';
import { RigMotionEngine } from '../tools/RigMotionEngine';
import { OpticsEngine } from './OpticsEngine';
import { PhysicsSystems } from './PhysicsSystems';
import { HistoryManager } from './HistoryManager';
import { WorldStreaming } from './WorldStreaming';
import { SoundEngine } from '../audio/SoundEngine';
import { sharedWasmAccelerator } from '../wasm/WasmAccelerator';
import { CHUNKS_X, CHUNKS_Y, CHUNK_SIZE, WORLD_HEIGHT, WORLD_WIDTH, WorldGrid } from './WorldGrid';

export class SimulationEngine {
  public readonly registry: ElementRegistry;
  public readonly grid: WorldGrid;
  public readonly pressure: PressureField;
  public readonly rigidBodies: RigidBodyBridge;
  public readonly rigs: RigMotionEngine;
  public readonly optics: OpticsEngine;
  public readonly systems: PhysicsSystems;
  public readonly history: HistoryManager;
  public readonly streaming: WorldStreaming;
  public readonly sound: SoundEngine;

  public paused = false;
  public speedMultiplier = 1;
  public ambientTemp = 20.0;
  public sunlightFactor = 0.92;

  private readonly fireId: number;
  private readonly smokeId: number;
  private readonly plasmaId: number;
  private readonly steamId: number;
  private readonly arcSparkId: number;
  private readonly gravelId: number;
  private readonly ashId: number;
  private readonly magmaId: number;
  private readonly waterId: number;
  private readonly waterSourceId: number;
  private readonly drainGrateId: number;
  private readonly magmaVentId: number;
  private readonly solarCellId: number;
  private readonly windTurbineId: number;
  private readonly sensorThermalId: number;
  private readonly blastingCapId: number;

  constructor(registry: ElementRegistry = defaultRegistry) {
    this.registry = registry;
    this.grid = new WorldGrid(registry);
    this.pressure = new PressureField();
    this.rigidBodies = new RigidBodyBridge();
    this.rigs = new RigMotionEngine();
    this.optics = new OpticsEngine();
    this.systems = new PhysicsSystems(registry);
    this.history = new HistoryManager();
    this.streaming = new WorldStreaming();
    this.sound = new SoundEngine();

    this.fireId = registry.getId('fire');
    this.smokeId = registry.getId('smoke');
    this.plasmaId = registry.getId('plasma');
    this.steamId = registry.getId('steam');
    this.arcSparkId = registry.getId('arc_spark');
    this.gravelId = registry.getId('gravel');
    this.ashId = registry.getId('ash');
    this.magmaId = registry.getId('magma');
    this.waterId = registry.getId('water');
    this.waterSourceId = registry.getId('water_source');
    this.drainGrateId = registry.getId('drain_grate');
    this.magmaVentId = registry.getId('magma_vent');
    this.solarCellId = registry.getId('solar_cell');
    this.windTurbineId = registry.getId('wind_turbine');
    this.sensorThermalId = registry.getId('sensor_thermal');
    this.blastingCapId = registry.getId('blasting_cap');
  }

  public get backendName(): 'rust-wasm' | 'ts-fallback' {
    return sharedWasmAccelerator.backend;
  }

  public clearAll(): void {
    this.rigidBodies.clear(this.grid);
    this.rigs.clear(this.grid);
    this.pressure.clear();
    this.systems.resetStats();
    this.grid.clear();
  }

  public detonate(cx: number, cy: number, power: number, heat = 1800): void {
    const reg = this.registry;
    // Confined cave/chamber amplification: trapped gas expands with 2x-3x peak overpressure & shockwave!
    const baseRadius = Math.max(4, Math.round(power * 2.2));
    const confinement = this.pressure.measureConfinement(cx, cy, Math.max(24, baseRadius * 2.6));
    const effPower = power * (1 + confinement * 0.75);
    const radius = Math.max(4, Math.round(effPower * 2.2));
    const rSq = radius * radius;

    this.pressure.addImpulse(cx, cy, radius * 2.8, effPower * 24 * (1 + confinement * 1.4), 0, 0);
    this.pressure.addShockwave(cx, cy, radius * 3.0, effPower * 15 * (1 + confinement * 1.3));
    this.sound.playExplosion(effPower);

    let extraFuelPressure = 0;

    for (let dy = -radius; dy <= radius; dy++) {
      const y = Math.round(cy + dy);
      if (y < 1 || y >= WORLD_HEIGHT - 1) continue;
      for (let dx = -radius; dx <= radius; dx++) {
        const x = Math.round(cx + dx);
        if (x < 1 || x >= WORLD_WIDTH - 1) continue;
        const dSq = dx * dx + dy * dy;
        if (dSq > rSq) continue;

        const idx = y * WORLD_WIDTH + x;
        if (this.grid.rigidMask[idx] !== 0) continue;

        const dist = Math.sqrt(dSq);
        const normDist = dist / radius;
        const mat = this.grid.matId[idx];
        const blastRes = reg.blastRes[mat];
        const exp = reg.explosivePower[mat];

        // Chain-detonate neighboring explosives (methane, hydrogen, propane, gunpowder, TNT, C4)
        // BEFORE destroying them so explosions propagate across an entire filled cave!
        if (exp > 0 && dSq > 0) {
          if (normDist >= 0.58) {
            // Superheat the outer rim of the fuel pocket so the detonation front races outward next tick
            const targetT = Math.max(reg.explosiveTemp[mat] + 280, heat * 0.85);
            this.grid.temp[idx] = Math.min(4000, Math.max(this.grid.temp[idx], targetT));
            this.grid.markDirty(x, y);
            continue;
          } else {
            extraFuelPressure += exp * 0.85;
          }
        }

        // Indestructible / high-blast-resistance barrier survives outer shockwave
        const localPower = effPower * (1 - normDist * 0.68);
        if (mat !== 0 && blastRes >= 9.9) {
          this.grid.temp[idx] = Math.min(4000, this.grid.temp[idx] + heat * 0.25);
          continue;
        }

        if (mat === 0 || localPower > blastRes * 0.92) {
          const rnd = this.grid.fastRand();
          const len = dist || 1;
          if (normDist < 0.35) {
            this.grid.setCell(x, y, rnd < 0.45 ? this.plasmaId : this.fireId, heat);
          } else if (normDist < 0.78) {
            this.grid.setCell(x, y, rnd < 0.5 ? this.fireId : rnd < 0.8 ? this.smokeId : 0, heat * 0.65);
          } else if (mat !== 0 && reg.stateCode[mat] === 0 && rnd < 0.35) {
            // Shatter rock/brick/wood edge into flying powder debris (gravel/ash, never floating solid stone!)
            const debrisMat = reg.get(mat).tags.includes('rock') ? this.gravelId : this.ashId;
            this.grid.setCell(x, y, debrisMat, heat * 0.35);
            this.grid.vx[idx] = (dx / len) * effPower * 1.1;
            this.grid.vy[idx] = (dy / len) * effPower * 1.1 - 1.6;
          } else if (rnd < 0.72) {
            this.grid.setCell(x, y, 0, heat * 0.35);
          }
          this.grid.markDirty(x, y);
        } else {
          // Shock-heat surviving outer walls & kick loose nearby particles
          this.grid.temp[idx] = Math.min(4000, this.grid.temp[idx] + heat * (1 - normDist) * 0.75);
          if (reg.stateCode[mat] >= 1) {
            const len = dist || 1;
            this.grid.vx[idx] += (dx / len) * effPower * 0.75;
            this.grid.vy[idx] += (dy / len) * effPower * 0.75 - 0.8;
          }
          this.grid.markDirty(x, y);
        }
      }
    }

    // Secondary pressure & shockwave surge from consumed explosive fuel in the core
    if (extraFuelPressure > 1) {
      const bonus = Math.min(180, extraFuelPressure * (1 + confinement * 1.6));
      this.pressure.addImpulse(cx, cy, radius * 3.4, bonus, 0, 0);
      this.pressure.addShockwave(cx, cy, radius * 3.6, bonus * 0.65);
    }
  }

  public step(): void {
    const g = this.grid;
    g.tickCount++;
    const tick = g.tickCount;
    const parity = tick & 1;

    // 1. Pressure & Velocity Eulerian solver + Wave 2 physics beginStep
    this.pressure.step(g);
    this.systems.beginStep(g, this.pressure);

    // 2. Destructible Rigid Bodies & Articulated Pixel Rigs
    const pendingExplosions: Array<[number, number, number, number]> = [];
    this.rigidBodies.step(g, (x, y, p, h) => pendingExplosions.push([x, y, p, h]), this.pressure);
    this.rigs.step(g, (x, y, p, h) => pendingExplosions.push([x, y, p, h]), this.pressure);

    // 3. Swap double-buffered chunk dirty rectangles
    g.swapDirtyBuffers();

    const reg = this.registry;
    const matId = g.matId;
    const temp = g.temp;
    const life = g.life;
    const charge = g.charge;
    const clock = g.clock;
    const rigidMask = g.rigidMask;
    const frozenMask = g.frozenMask;

    let particleCount = 0;

    // 4. Cellular Automaton Pass (Bottom-to-top rows inside active dirty chunks)
    for (let cy = CHUNKS_Y - 1; cy >= 0; cy--) {
      for (let cx = 0; cx < CHUNKS_X; cx++) {
        const c = cy * CHUNKS_X + cx;
        const dMinX = g.dirtyMinX[c];
        const dMaxX = g.dirtyMaxX[c];
        if (dMinX > dMaxX) continue;

        const dMinY = g.dirtyMinY[c];
        const dMaxY = g.dirtyMaxY[c];
        const xStartBase = cx * CHUNK_SIZE + dMinX;
        const xEndBase = cx * CHUNK_SIZE + dMaxX;
        const yStart = cy * CHUNK_SIZE + dMinY;
        const yEnd = cy * CHUNK_SIZE + dMaxY;

        for (let y = yEnd; y >= yStart; y--) {
          const leftToRight = ((y + tick) & 1) === 0;
          const rowOffset = y * WORLD_WIDTH;

          for (let stepX = 0; stepX <= xEndBase - xStartBase; stepX++) {
            const x = leftToRight ? xStartBase + stepX : xEndBase - stepX;
            const idx = rowOffset + x;
            const m = matId[idx];
            if (m === 0) continue;

            particleCount++;
            if (frozenMask[idx] !== 0) continue;
            if (rigidMask[idx] !== 0) continue;
            if (clock[idx] === parity) continue;
            clock[idx] = parity;

            // A. Lifetime decay (fire, smoke, plasma, wet_concrete curing, sparks)
            const decay = reg.lifeDecay[m];
            if (decay > 0) {
              if (life[idx] <= 1) {
                const nextId = reg.decayInto[m];
                g.setCell(x, y, nextId, nextId === 0 ? this.ambientTemp : temp[idx]);
                continue;
              } else {
                life[idx]--;
                g.markDirty(x, y);
              }
            }

            // B. Thermal conduction (4-neighbor Fourier diffusion with harmonic heat capacity for unconditional stability)
            let curT = temp[idx];
            const kSelf = reg.thermalCond[m];
            const cSelf = Math.max(0.2, reg.specificHeat[m]);
            let heatFlux = 0;

            if (x > 0) {
              const ni = idx - 1;
              const nm = matId[ni];
              const k = Math.min(kSelf, reg.thermalCond[nm] || 0.04);
              const cN = Math.max(0.2, reg.specificHeat[nm]);
              const cEff = (cSelf * cN) / (cSelf + cN);
              const dQ = (temp[ni] - curT) * k * 0.22 * cEff;
              heatFlux += dQ;
              temp[ni] -= dQ / cN;
              if (Math.abs(dQ) > 0.08) g.markDirty(x - 1, y);
            }
            if (x < WORLD_WIDTH - 1) {
              const ni = idx + 1;
              const nm = matId[ni];
              const k = Math.min(kSelf, reg.thermalCond[nm] || 0.04);
              const cN = Math.max(0.2, reg.specificHeat[nm]);
              const cEff = (cSelf * cN) / (cSelf + cN);
              const dQ = (temp[ni] - curT) * k * 0.22 * cEff;
              heatFlux += dQ;
              temp[ni] -= dQ / cN;
              if (Math.abs(dQ) > 0.08) g.markDirty(x + 1, y);
            }
            if (y > 0) {
              const ni = idx - WORLD_WIDTH;
              const nm = matId[ni];
              const k = Math.min(kSelf, reg.thermalCond[nm] || 0.04);
              const cN = Math.max(0.2, reg.specificHeat[nm]);
              const cEff = (cSelf * cN) / (cSelf + cN);
              const dQ = (temp[ni] - curT) * k * 0.22 * cEff;
              heatFlux += dQ;
              temp[ni] -= dQ / cN;
              if (Math.abs(dQ) > 0.08) g.markDirty(x, y - 1);
            }
            if (y < WORLD_HEIGHT - 1) {
              const ni = idx + WORLD_WIDTH;
              const nm = matId[ni];
              const k = Math.min(kSelf, reg.thermalCond[nm] || 0.04);
              const cN = Math.max(0.2, reg.specificHeat[nm]);
              const cEff = (cSelf * cN) / (cSelf + cN);
              const dQ = (temp[ni] - curT) * k * 0.22 * cEff;
              heatFlux += dQ;
              temp[ni] -= dQ / cN;
              if (Math.abs(dQ) > 0.08) g.markDirty(x, y + 1);
            }

            curT += heatFlux / cSelf;
            // Gentle radiative cooling / warming toward ambient (geothermal maintenance for deep magma)
            if (m === this.magmaId && y >= WORLD_HEIGHT - 72 && curT > 960) {
              curT += (1380 - curT) * 0.025;
              g.markDirty(x, y);
            } else if (Math.abs(curT - this.ambientTemp) > 1) {
              curT += (this.ambientTemp - curT) * 0.0018;
              if (Math.abs(curT - this.ambientTemp) > 8) g.markDirty(x, y);
            }
            temp[idx] = curT;

            // C. Electricity propagation, Active Emitters, Generators, Sensors & Joule heating
            if (m === this.waterSourceId) {
              g.markDirty(x, y);
              if (g.fastRand() < 0.38) {
                if (y < WORLD_HEIGHT - 1 && matId[idx + WORLD_WIDTH] === 0 && rigidMask[idx + WORLD_WIDTH] === 0) {
                  g.setCell(x, y + 1, this.waterId, this.ambientTemp);
                } else {
                  const sx = x + (g.fastRand() < 0.5 ? 1 : -1);
                  if (sx >= 0 && sx < WORLD_WIDTH) {
                    const si = rowOffset + sx;
                    if (matId[si] === 0 && rigidMask[si] === 0) {
                      g.setCell(sx, y, this.waterId, this.ambientTemp);
                    }
                  }
                }
              }
            } else if (m === this.drainGrateId) {
              if (((tick + x + y) & 3) === 0) g.markDirty(x, y);
              if (y > 0) {
                const ui = idx - WORLD_WIDTH;
                if (rigidMask[ui] === 0 && reg.stateCode[matId[ui]] === 2) g.setCell(x, y - 1, 0, this.ambientTemp);
              }
              if (x > 0) {
                const li = idx - 1;
                if (rigidMask[li] === 0 && reg.stateCode[matId[li]] === 2) g.setCell(x - 1, y, 0, this.ambientTemp);
              }
              if (x < WORLD_WIDTH - 1) {
                const ri = idx + 1;
                if (rigidMask[ri] === 0 && reg.stateCode[matId[ri]] === 2) g.setCell(x + 1, y, 0, this.ambientTemp);
              }
              if (y < WORLD_HEIGHT - 1) {
                const di = idx + WORLD_WIDTH;
                if (rigidMask[di] === 0 && reg.stateCode[matId[di]] === 2) g.setCell(x, y + 1, 0, this.ambientTemp);
              }
            } else if (m === this.magmaVentId) {
              curT = Math.max(curT, 1450);
              temp[idx] = curT;
              g.markDirty(x, y);
              if (y > 0) {
                const ui = idx - WORLD_WIDTH;
                if (matId[ui] === 0 && rigidMask[ui] === 0 && g.fastRand() < 0.14) {
                  g.setCell(x, y - 1, this.magmaId, 1420);
                } else if (matId[ui] === this.magmaId && temp[ui] < 1380) {
                  temp[ui] = 1420;
                  g.markDirty(x, y - 1);
                }
              }
            } else if (m === this.solarCellId) {
              g.markDirty(x, y);
              if (this.sunlightFactor > 0.25) {
                let occluded = false;
                for (let sy = y - 1; sy >= 0; sy -= sy > y - 8 ? 1 : 3) {
                  const am = matId[sy * WORLD_WIDTH + x];
                  if (am !== 0 && reg.opacity[am] > 0.65) {
                    occluded = true;
                    break;
                  }
                }
                if (!occluded) {
                  charge[idx] = 255;
                }
              }
            } else if (m === this.windTurbineId) {
              g.markDirty(x, y);
              let activeFlow = false;
              if (y > 0 && reg.stateCode[matId[idx - WORLD_WIDTH]] === 2) activeFlow = true;
              else if (x > 0 && reg.stateCode[matId[idx - 1]] === 2) activeFlow = true;
              else if (x < WORLD_WIDTH - 1 && reg.stateCode[matId[idx + 1]] === 2) activeFlow = true;
              else if (y < WORLD_HEIGHT - 1 && reg.stateCode[matId[idx + WORLD_WIDTH]] === 2) activeFlow = true;
              else {
                const [wx, wy] = this.pressure.sampleWindAt(x, y);
                if (Math.hypot(wx, wy) > 0.7) activeFlow = true;
              }
              if (activeFlow) {
                charge[idx] = 255;
              }
            } else if (m === this.sensorThermalId) {
              g.markDirty(x, y);
              if (curT >= 150) {
                charge[idx] = 255;
              }
            }

            if (reg.isPowerSource[m]) {
              charge[idx] = 255;
              g.markDirty(x, y);
            }
            const curCharge = charge[idx];
            if (curCharge >= 128) {
              if (m === this.blastingCapId) {
                pendingExplosions.push([x, y, 7.5, 2600]);
                continue;
              }
              // Active electrical pulse! Propagate to ready conductive neighbors
              const res = reg.elecRes[m];
              if (res > 0.1) {
                curT += res * 22.0;
                temp[idx] = curT;
              }
              // Peltier cooling when energized
              if (reg.get(m).tags.includes('cooler')) {
                curT = Math.max(-65, curT - 12);
                temp[idx] = curT;
              }
              // Spark igniter arc emission
              if (reg.get(m).tags.includes('igniter') && y > 0 && matId[idx - WORLD_WIDTH] === 0 && g.fastRand() < 0.25) {
                g.setCell(x, y - 1, this.arcSparkId, 2400);
              }

              const spreadCharge = (nx: number, ny: number) => {
                if (nx < 0 || nx >= WORLD_WIDTH || ny < 0 || ny >= WORLD_HEIGHT) return;
                const ni = ny * WORLD_WIDTH + nx;
                const nm = matId[ni];
                if (nm === 0 || reg.elecCond[nm] <= 0.08) return;
                if (reg.isGround[nm]) {
                  charge[ni] = 0;
                  return;
                }
                const semi = reg.semiCode[nm];
                if (semi === 3 && temp[ni] < 80) return;  // NTC conducts only when hot
                if (semi === 4 && temp[ni] > 100) return; // PTC cuts off when hot
                if (charge[ni] === 0 && g.fastRand() < reg.elecCond[nm]) {
                  charge[ni] = 248;
                  g.markDirty(nx, ny);
                }
              };

              spreadCharge(x - 1, y);
              spreadCharge(x + 1, y);
              spreadCharge(x, y - 1);
              spreadCharge(x, y + 1);
              // Diagonal wire support
              spreadCharge(x - 1, y - 1);
              spreadCharge(x + 1, y - 1);
              spreadCharge(x - 1, y + 1);
              spreadCharge(x + 1, y + 1);

              charge[idx] = reg.isPowerSource[m] ? 255 : 120;
              g.markDirty(x, y);
            } else if (curCharge > 0) {
              // Refractory cooldown ticks down 120 -> 0
              charge[idx] = Math.max(0, curCharge - 24);
              g.markDirty(x, y);
            }

            // C2. Specialized Subsystems (#2-#35)
            if (this.systems.stepCell(g, this.pressure, this.sound, x, y, idx, m, pendingExplosions)) {
              continue;
            }

            // D. Explosions, Auto-Ignition, Pressure-Dependent Phase Changes (#1)
            const expPower = reg.explosivePower[m];
            if (expPower > 0 && curT >= reg.explosiveTemp[m]) {
              pendingExplosions.push([x, y, expPower, Math.max(1800, reg.burnTemp[m] || 2200)]);
              continue;
            }

            if (reg.flammability[m] > 0 && curT >= reg.autoIgnite[m]) {
              temp[idx] = Math.max(curT, reg.burnTemp[m]);
              if (g.fastRand() < Math.max(0.015, reg.burnRate[m])) {
                const nextMat = reg.burnInto[m];
                g.setCell(x, y, nextMat, reg.burnTemp[m]);
                if (y > 0 && matId[idx - WORLD_WIDTH] === 0 && reg.burnGas[m] > 0 && g.fastRand() < 0.65) {
                  g.setCell(x, y - 1, reg.burnGas[m], reg.burnTemp[m] * 0.7);
                }
                continue;
              }
              g.markDirty(x, y);
            }

            const localPressure = this.pressure.samplePressureAt(x, y);
            if (curT >= this.systems.effectiveMeltPoint(reg.meltPoint[m], localPressure, m) && reg.meltInto[m] !== -1) {
              g.setCell(x, y, reg.meltInto[m], curT);
              continue;
            }
            if (curT <= reg.freezePoint[m] && reg.freezeInto[m] !== -1) {
              g.setCell(x, y, reg.freezeInto[m], curT);
              continue;
            }
            if (curT >= this.systems.effectiveBoilPoint(reg.boilPoint[m], localPressure) && reg.boilInto[m] !== -1) {
              const target = reg.boilInto[m];
              g.setCell(x, y, target, curT);
              if (target === reg.getId('sand') || target === reg.getId('dirt') || target === reg.getId('oak_wood') || target === reg.getId('cloth')) {
                if (y > 0 && matId[idx - WORLD_WIDTH] === 0) {
                  g.setCell(x, y - 1, this.steamId, 110);
                }
              }
              continue;
            }
            if (curT <= reg.condensePoint[m] && reg.condenseInto[m] !== -1) {
              g.setCell(x, y, reg.condenseInto[m], curT);
              continue;
            }

            // E. O(1) Compiled Chemical & Environmental Reactions
            let reacted = false;
            const nOffsets: Array<[number, number]> = [
              [x, y + 1],
              [x + (g.fastRand() < 0.5 ? 1 : -1), y],
              [x, y - 1],
            ];
            for (const [nx, ny] of nOffsets) {
              if (nx < 0 || nx >= WORLD_WIDTH || ny < 0 || ny >= WORLD_HEIGHT) continue;
              const ni = ny * WORLD_WIDTH + nx;
              if (rigidMask[ni] !== 0 || frozenMask[ni] !== 0) continue;
              const nm = matId[ni];

              // Thermal boost from burning/molten neighbor to ignitable fuel
              if (nm !== 0 && reg.isIgnitingSource[nm] && reg.flammability[m] > 0 && g.fastRand() < reg.flammability[m] * 0.25) {
                temp[idx] = Math.max(temp[idx], reg.autoIgnite[m] + 40);
                g.markDirty(x, y);
              }

              const rule = reg.compiledReactions.get((m << 16) | nm);
              if (!rule) continue;
              if (curT < rule.tempMin || curT > rule.tempMax) continue;
              if (rule.requiresCharge && charge[idx] < 128 && charge[ni] < 128) continue;
              if (g.fastRand() > rule.chance) continue;

              if (rule.label) this.systems.recordReaction(rule.label, tick);

              if (rule.explodePower > 0) {
                pendingExplosions.push([x, y, rule.explodePower, Math.max(1800, curT + rule.heatDelta)]);
                reacted = true;
                break;
              }
              const nextT = Math.max(-250, Math.min(5000, curT + rule.heatDelta));
              if (rule.outA !== -1) g.setCell(x, y, rule.outA, nextT);
              else {
                temp[idx] = nextT;
                g.markDirty(x, y);
              }
              if (rule.outB !== -1) g.setCell(nx, ny, rule.outB, nextT);
              else {
                temp[ni] = nextT;
                g.markDirty(nx, ny);
              }
              if (rule.pressureDelta !== 0) {
                this.pressure.addImpulse(x, y, 8, rule.pressureDelta);
              }
              if (rule.heatDelta > 180) this.sound.playFizz();
              reacted = true;
              break;
            }
            if (reacted) continue;

            // F. Physical State Kinematics (Powder, Liquid, Gas/Plasma + Pressure Wind)
            const state = reg.stateCode[m];
            if (state === 0) continue; // solid

            const selfDensity = reg.density[m];

            if (state === 1) {
              // POWDER: blast-wind impulse + gravity fall + angle-of-repose slide
              const [wx, wy] = this.pressure.sampleWindAt(x, y);
              if (Math.abs(wx) > 1.35 || Math.abs(wy) > 1.35) {
                g.vx[idx] = Math.max(-8, Math.min(8, g.vx[idx] + wx * 0.32));
                g.vy[idx] = Math.max(-8, Math.min(8, g.vy[idx] + wy * 0.32));
              }

              // Downward move (or sink through lower-density liquids/gases)
              if (y < WORLD_HEIGHT - 1) {
                const belowIdx = idx + WORLD_WIDTH;
                if (rigidMask[belowIdx] === 0) {
                  const bm = matId[belowIdx];
                  const bState = reg.stateCode[bm];
                  if (bm === 0 || (bState >= 2 && selfDensity > reg.density[bm])) {
                    g.swapCells(idx, x, y, belowIdx, x, y + 1);
                    continue;
                  }
                }
                // Diagonal slide governed by repose & viscosity
                if (g.fastRand() > reg.repose[m] * 0.35) {
                  const dir = g.fastRand() < 0.5 ? 1 : -1;
                  for (let attempt = 0; attempt < 2; attempt++) {
                    const dx = attempt === 0 ? dir : -dir;
                    const nx = x + dx;
                    if (nx < 0 || nx >= WORLD_WIDTH) continue;
                    const diagIdx = idx + WORLD_WIDTH + dx;
                    if (rigidMask[diagIdx] !== 0) continue;
                    const dm = matId[diagIdx];
                    const dState = reg.stateCode[dm];
                    if (dm === 0 || (dState >= 2 && selfDensity > reg.density[dm])) {
                      g.swapCells(idx, x, y, diagIdx, nx, y + 1);
                      break;
                    }
                  }
                }
              }
            } else if (state === 2) {
              // LIQUID: blast-wind splash coupling, gravity, buoyancy (sinks under lighter liquids/gases AND buoyant light powders),
              // and bidirectional hydrostatic leveling with persistent flow momentum (prevents water mountains!)
              const [wx, wy] = this.pressure.sampleWindAt(x, y);
              if (Math.abs(wx) > 1.6 || Math.abs(wy) > 1.6) {
                g.vx[idx] = Math.max(-8, Math.min(8, g.vx[idx] + wx * 0.36));
                g.vy[idx] = Math.max(-8, Math.min(8, g.vy[idx] + wy * 0.36));
                g.markDirty(x, y);
              }
              if (g.fastRand() < reg.viscosity[m] * 0.65) {
                g.markDirty(x, y);
                continue;
              }

              const canDisplace = (tm: number): boolean => {
                if (tm === 0) return true;
                const ts = reg.stateCode[tm];
                if (ts >= 2) return selfDensity > reg.density[tm] + 10;
                if (ts === 1) return selfDensity > reg.density[tm] + 50; // light powders (snow, sawdust, charcoal) float!
                return false;
              };

              // Persistent horizontal flow preference stored in vx (±0.35, below ballistic threshold 0.9)
              const prevVx = g.vx[idx];
              const flowDir = prevVx > 0.05 ? 1 : prevVx < -0.05 ? -1 : g.fastRand() < 0.5 ? 1 : -1;

              if (y < WORLD_HEIGHT - 1) {
                const belowIdx = idx + WORLD_WIDTH;
                if (rigidMask[belowIdx] === 0 && frozenMask[belowIdx] === 0 && canDisplace(matId[belowIdx])) {
                  g.swapCells(idx, x, y, belowIdx, x, y + 1);
                  continue;
                }
                let moved = false;
                for (let attempt = 0; attempt < 2; attempt++) {
                  const dx = attempt === 0 ? flowDir : -flowDir;
                  const nx = x + dx;
                  if (nx < 0 || nx >= WORLD_WIDTH) continue;
                  const diagIdx = idx + WORLD_WIDTH + dx;
                  if (rigidMask[diagIdx] !== 0 || frozenMask[diagIdx] !== 0) continue;
                  if (canDisplace(matId[diagIdx])) {
                    g.vx[idx] = dx * 0.35;
                    g.swapCells(idx, x, y, diagIdx, nx, y + 1);
                    moved = true;
                    break;
                  }
                }
                if (moved) continue;
              }

              // Bidirectional hydrostatic horizontal leveling
              const hasLiquidAbove = y > 0 && reg.stateCode[matId[idx - WORLD_WIDTH]] === 2;
              const baseDisp = Math.max(1, reg.dispersion[m]);
              const disp = hasLiquidAbove && reg.viscosity[m] < 0.25 ? Math.min(16, baseDisp * 2) : baseDisp;

              const scanHorizontal = (dir: number): { targetX: number; dropDown: boolean } => {
                let bestX = x;
                for (let s = 1; s <= disp; s++) {
                  const nx = x + dir * s;
                  if (nx < 0 || nx >= WORLD_WIDTH) break;
                  const si = rowOffset + nx;
                  if (rigidMask[si] !== 0 || frozenMask[si] !== 0) break;
                  const sm = matId[si];
                  if (sm === 0 || reg.stateCode[sm] >= 3) {
                    bestX = nx;
                    // Stop at first ledge drop-off so water cascades smoothly down instead of flying across air
                    if (y < WORLD_HEIGHT - 1) {
                      const dropIdx = si + WORLD_WIDTH;
                      if (rigidMask[dropIdx] === 0 && frozenMask[dropIdx] === 0 && canDisplace(matId[dropIdx])) {
                        return { targetX: nx, dropDown: true };
                      }
                    }
                  } else {
                    break;
                  }
                }
                return { targetX: bestX, dropDown: false };
              };

              let chosenDir = flowDir;
              let res = scanHorizontal(flowDir);
              if (res.targetX === x) {
                chosenDir = -flowDir;
                res = scanHorizontal(-flowDir);
              }

              if (res.targetX !== x) {
                g.vx[idx] = chosenDir * 0.35;
                if (res.dropDown && y < WORLD_HEIGHT - 1) {
                  g.swapCells(idx, x, y, (y + 1) * WORLD_WIDTH + res.targetX, res.targetX, y + 1);
                } else {
                  g.swapCells(idx, x, y, rowOffset + res.targetX, res.targetX, y);
                }
              } else {
                // Reverse stored flow direction upon hitting a container wall
                g.vx[idx] = -flowDir * 0.35;
              }
            } else {
              // GAS / PLASMA: buoyancy relative to Air (1.225 kg/m^3) + PressureField wind + bidirectional diffusion
              const [wx, wy] = this.pressure.sampleWindAt(x, y);
              const buoyantRise = selfDensity < 1.225 || curT > 95;
              const targetDy = wy < -0.5 ? -1 : wy > 0.5 ? 1 : buoyantRise ? -1 : 1;
              const targetDx =
                Math.abs(wx) > 0.35
                  ? wx > 0
                    ? 1
                    : -1
                  : g.fastRand() < 0.5
                    ? 1
                    : -1;

              let nx = x;
              let ny = y + targetDy;
              if (g.fastRand() < 0.55) nx += targetDx;

              if (nx >= 0 && nx < WORLD_WIDTH && ny >= 0 && ny < WORLD_HEIGHT) {
                const ni = ny * WORLD_WIDTH + nx;
                if (rigidMask[ni] === 0 && frozenMask[ni] === 0) {
                  const nm = matId[ni];
                  if (
                    nm === 0 ||
                    (reg.stateCode[nm] >= 3 &&
                      ((targetDy < 0 && selfDensity < reg.density[nm]) ||
                        (targetDy > 0 && selfDensity > reg.density[nm])))
                  ) {
                    g.swapCells(idx, x, y, ni, nx, ny);
                    continue;
                  }
                }
              }
              // Bidirectional sideways diffusion (prevents heavy/light gases freezing in mounds or stalactites)
              for (let attempt = 0; attempt < 2; attempt++) {
                const dx = attempt === 0 ? targetDx : -targetDx;
                const sx = x + dx;
                if (sx < 0 || sx >= WORLD_WIDTH) continue;
                const si = rowOffset + sx;
                if (rigidMask[si] !== 0 || frozenMask[si] !== 0) continue;
                const sm = matId[si];
                if (sm === 0 || (reg.stateCode[sm] >= 3 && sm !== m && g.fastRand() < 0.35)) {
                  g.swapCells(idx, x, y, si, sx, y);
                  break;
                }
              }
            }
          }
        }
      }
    }

    // 5. Execute deferred explosions cleanly outside row scan (spatially deduplicated for smooth 60 FPS cave chain-blasts)
    const executed: Array<[number, number]> = [];
    for (const [ex, ey, ep, eh] of pendingExplosions) {
      let tooClose = false;
      for (const [px, py] of executed) {
        if (Math.abs(ex - px) <= 4 && Math.abs(ey - py) <= 4) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;
      executed.push([ex, ey]);
      this.detonate(ex, ey, ep, eh);
      if (executed.length >= 24) break;
    }

    // 6. Optical Laser / Solar Lens Ray-Tracing & End-of-Step Telemetry/Foley
    this.optics.step(g, reg, this.sunlightFactor);
    this.systems.endStep(g, this.pressure, this.sound);

    g.activeParticles = particleCount;
  }
}
