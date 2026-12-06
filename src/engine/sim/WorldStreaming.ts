import {
  decodeRleU16,
  decodeSparseTemp,
  encodeRleU16,
  encodeSparseTemp,
} from '../wasm/rleWorker';
import { SimulationEngine } from './SimulationEngine';
import { WORLD_CELLS, WORLD_HEIGHT, WORLD_WIDTH } from './WorldGrid';

export interface SectorSnapshot {
  sx: number;
  sy: number;
  matRle: number[];
  tempSparse: number[];
  frozenIndices: number[];
}

function hash2D(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 12.9898 + y * 78.233 + seed * 39.41) * 43758.5453;
  return n - Math.floor(n);
}

function valueNoise1D(x: number, seed: number): number {
  const xi = Math.floor(x);
  const xf = x - xi;
  const t = xf * xf * (3 - 2 * xf);
  const a = hash2D(xi, 0, seed);
  const b = hash2D(xi + 1, 0, seed);
  return a * (1 - t) + b * t;
}

export class WorldStreaming {
  public currentSx = 0;
  public currentSy = 0;
  private readonly sectors = new Map<string, SectorSnapshot>();

  public static keyOf(sx: number, sy: number): string {
    return `${sx},${sy}`;
  }

  public reset(): void {
    this.currentSx = 0;
    this.currentSy = 0;
    this.sectors.clear();
  }

  public hasVisited(sx: number, sy: number): boolean {
    return (sx === this.currentSx && sy === this.currentSy) || this.sectors.has(WorldStreaming.keyOf(sx, sy));
  }

  public saveCurrent(sim: SimulationEngine): void {
    const g = sim.grid;
    const frozenIndices: number[] = [];
    for (let i = 0; i < WORLD_CELLS; i++) {
      if (g.frozenMask[i] !== 0) frozenIndices.push(i);
    }
    const key = WorldStreaming.keyOf(this.currentSx, this.currentSy);
    this.sectors.set(key, {
      sx: this.currentSx,
      sy: this.currentSy,
      matRle: encodeRleU16(g.matId),
      tempSparse: encodeSparseTemp(g.temp, sim.ambientTemp),
      frozenIndices,
    });
  }

  public switchSector(sim: SimulationEngine, nextSx: number, nextSy: number): void {
    if (nextSx === this.currentSx && nextSy === this.currentSy) return;
    this.saveCurrent(sim);

    this.currentSx = nextSx;
    this.currentSy = nextSy;
    const key = WorldStreaming.keyOf(nextSx, nextSy);
    const cached = this.sectors.get(key);

    sim.rigidBodies.clear(sim.grid);
    sim.rigs.clear(sim.grid);
    sim.pressure.clear();
    sim.grid.clear();

    if (cached) {
      sim.grid.matId.set(decodeRleU16(cached.matRle, WORLD_CELLS));
      decodeSparseTemp(cached.tempSparse, sim.grid.temp, sim.ambientTemp);
      for (const idx of cached.frozenIndices) {
        if (idx >= 0 && idx < WORLD_CELLS) sim.grid.frozenMask[idx] = 1;
      }
      const reg = sim.registry;
      for (let i = 0; i < WORLD_CELLS; i++) {
        sim.grid.ph[i] = reg.defaultPh[sim.grid.matId[i]];
      }
      sim.grid.markAllDirty();
      return;
    }

    this.generateProceduralSector(sim, nextSx, nextSy);
  }

  private generateProceduralSector(sim: SimulationEngine, sx: number, sy: number): void {
    const reg = sim.registry;
    const g = sim.grid;
    const stoneId = reg.getId('stone');
    const graniteId = reg.getId('granite');
    const limestoneId = reg.getId('limestone');
    const dirtId = reg.getId('dirt');
    const grassId = reg.getId('grass');
    const waterId = reg.getId('water');
    const ironId = reg.getId('iron');
    const coalId = reg.getId('coal');
    const uraniumId = reg.getId('uranium');
    const magmaId = reg.getId('magma');
    const bedrockId = reg.getId('bedrock');

    // Deterministic continuous height profile indexed by global world X = sx * WORLD_WIDTH + x
    if (sy > 0) {
      // Deep subterranean sector: basalt/granite cavern with lava veins and ore seams
      for (let y = 0; y < WORLD_HEIGHT; y++) {
        for (let x = 0; x < WORLD_WIDTH; x++) {
          const gx = sx * WORLD_WIDTH + x;
          const gy = sy * WORLD_HEIGHT + y;
          const n =
            Math.sin(gx * 0.025) * Math.cos(gy * 0.03) +
            Math.sin(gx * 0.06 + gy * 0.05) * 0.45;
          if (n > 0.42) {
            if (y > WORLD_HEIGHT - 64 && Math.abs(n - 0.5) < 0.14) {
              g.setCell(x, y, magmaId, 1320);
            }
            continue;
          }
          let mat = n < -0.55 ? graniteId : stoneId;
          const vein = hash2D(gx >> 2, gy >> 2, 913);
          if (vein > 0.965) mat = uraniumId;
          else if (vein > 0.92) mat = ironId;
          else if (vein > 0.87) mat = coalId;
          g.setCell(x, y, mat);
        }
      }
      for (let x = 0; x < WORLD_WIDTH; x++) {
        g.setCell(x, WORLD_HEIGHT - 1, bedrockId);
      }
    } else if (sy < 0) {
      // High atmospheric / floating cloud-plateau sector
      for (let x = 0; x < WORLD_WIDTH; x++) {
        const gx = sx * WORLD_WIDTH + x;
        const h = valueNoise1D(gx * 0.012, 701);
        if (h > 0.62) {
          const topY = Math.round(WORLD_HEIGHT * 0.72 - (h - 0.62) * 140);
          const bottomY = Math.min(WORLD_HEIGHT - 20, topY + Math.round((h - 0.58) * 180));
          for (let y = topY; y <= bottomY; y++) {
            g.setCell(x, y, y === topY ? grassId : y < topY + 6 ? dirtId : limestoneId);
          }
        }
      }
    } else {
      // Surface horizon sector seamlessly continuing geology with hills, valleys, and aquifers
      for (let x = 0; x < WORLD_WIDTH; x++) {
        const gx = sx * WORLD_WIDTH + x;
        const n1 = valueNoise1D(gx * 0.008, 101);
        const n2 = valueNoise1D(gx * 0.028, 202) * 0.35;
        const surfY = Math.round(WORLD_HEIGHT * 0.52 + (n1 + n2 - 0.68) * 130);
        const clampedSurf = Math.max(96, Math.min(WORLD_HEIGHT - 60, surfY));
        const waterLevel = Math.round(WORLD_HEIGHT * 0.62);

        for (let y = Math.min(clampedSurf, waterLevel); y < WORLD_HEIGHT; y++) {
          if (y < clampedSurf) {
            if (y >= waterLevel) g.setCell(x, y, waterId);
            continue;
          }
          if (y === clampedSurf && y < waterLevel) {
            g.setCell(x, y, grassId);
          } else if (y < clampedSurf + 14) {
            g.setCell(x, y, dirtId);
          } else if (y < clampedSurf + 60) {
            g.setCell(x, y, limestoneId);
          } else {
            const c = Math.sin(gx * 0.03) * Math.cos(y * 0.035);
            if (c > 0.62) continue;
            g.setCell(x, y, y > WORLD_HEIGHT - 80 ? graniteId : stoneId);
          }
        }
        g.setCell(x, WORLD_HEIGHT - 1, bedrockId);
      }
    }

    g.markAllDirty();
  }
}
