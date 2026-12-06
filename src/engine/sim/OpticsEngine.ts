import { ElementRegistry } from '../elements/registry';
import { WORLD_HEIGHT, WORLD_WIDTH, WorldGrid } from './WorldGrid';

export interface OpticalBeamSegment {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  color: string;
  intensity: number;
}

export class OpticsEngine {
  public readonly beams: OpticalBeamSegment[] = [];
  public focusHeatEvents = 0;

  public step(grid: WorldGrid, registry: ElementRegistry, sunlightFactor: number): void {
    this.beams.length = 0;
    this.focusHeatEvents = 0;

    const laserId = registry.getId('laser_emitter');
    const lensId = registry.getId('optical_lens');
    const fluoriteId = registry.getId('fluorite');
    const solarId = registry.getId('solar_cell');
    const matId = grid.matId;
    const temp = grid.temp;
    const charge = grid.charge;
    const energy = grid.energy;

    // 1. Collect laser emitters and optical lens pixels in a fast linear scan (sampled rows by 2px for emitters)
    const emitters: Array<{ x: number; y: number; energized: boolean }> = [];
    const lensBuckets = new Map<number, { sumX: number; sumY: number; count: number }>();

    for (let y = 2; y < WORLD_HEIGHT - 2; y += 2) {
      const row = y * WORLD_WIDTH;
      for (let x = 2; x < WORLD_WIDTH - 2; x += 2) {
        const m = matId[row + x];
        if (m === laserId) {
          emitters.push({ x, y, energized: charge[row + x] >= 90 || charge[row + x - 1] >= 90 });
        } else if (m === lensId) {
          const bk = ((x >> 4) << 10) | (y >> 4);
          let b = lensBuckets.get(bk);
          if (!b) {
            b = { sumX: 0, sumY: 0, count: 0 };
            lensBuckets.set(bk, b);
          }
          b.sumX += x;
          b.sumY += y;
          b.count++;
        }
      }
    }

    // 2. Solar Convergence through optical lenses (#8)
    if (sunlightFactor > 0.35 && lensBuckets.size > 0) {
      let count = 0;
      for (const b of lensBuckets.values()) {
        if (b.count < 3) continue;
        if (count++ >= 12) break;
        const lx = Math.round(b.sumX / b.count);
        const ly = Math.round(b.sumY / b.count);
        const focusX = Math.max(2, Math.min(WORLD_WIDTH - 3, lx));
        const focusY = Math.min(WORLD_HEIGHT - 4, ly + 28 + Math.min(22, b.count));

        // Check sunlight not blocked directly above lens
        let occluded = false;
        for (let sy = ly - 6; sy >= 4; sy -= 6) {
          const am = matId[sy * WORLD_WIDTH + lx];
          if (am !== 0 && am !== lensId && registry.opacity[am] > 0.72) {
            occluded = true;
            break;
          }
        }
        if (occluded) continue;

        // Trace focused solar ray downward from lens to first solid or focal target
        let hitX = focusX;
        let hitY = focusY;
        const steps = focusY - ly;
        for (let s = 3; s <= steps; s++) {
          const py = ly + s;
          if (py >= WORLD_HEIGHT - 1) break;
          const idx = py * WORLD_WIDTH + focusX;
          const hm = matId[idx];
          if (hm !== 0 && hm !== lensId && registry.opacity[hm] > 0.45) {
            hitY = py;
            temp[idx] = Math.min(2600, temp[idx] + 18 * sunlightFactor);
            if (hm === solarId) charge[idx] = 255;
            if (hm === fluoriteId) energy[idx] = 255;
            grid.markDirty(focusX, py);
            this.focusHeatEvents++;
            break;
          }
        }
        this.beams.push({
          x0: lx,
          y0: ly + 2,
          x1: hitX,
          y1: hitY,
          color: 'rgba(255, 218, 125, 0.72)',
          intensity: sunlightFactor,
        });
      }
    }

    // 3. Laser Emitter Coherent Ray Tracing with Refraction & Fluorescence (#8)
    let beamCount = 0;
    const seenClusters = new Set<number>();
    for (const em of emitters) {
      const ck = ((em.x >> 2) << 10) | (em.y >> 2);
      if (seenClusters.has(ck)) continue;
      seenClusters.add(ck);
      if (beamCount++ >= 16) break;

      // Determine beam direction: shoot toward first open cardinal side (default right)
      let dx = 1;
      let dy = 0;
      const rightOpen = em.x + 3 < WORLD_WIDTH && matId[em.y * WORLD_WIDTH + (em.x + 3)] !== laserId;
      const leftOpen = em.x - 3 >= 0 && matId[em.y * WORLD_WIDTH + (em.x - 3)] !== laserId;
      if (!rightOpen && leftOpen) {
        dx = -1;
      }

      let rx = em.x + dx * 3;
      let ry = em.y;
      let startX = rx;
      let startY = ry;
      let intensity = em.energized ? 1.45 : 0.82;
      const maxSteps = 540;
      let refracted = false;

      for (let s = 0; s < maxSteps; s++) {
        const ix = Math.round(rx);
        const iy = Math.round(ry);
        if (ix < 1 || ix >= WORLD_WIDTH - 1 || iy < 1 || iy >= WORLD_HEIGHT - 1) {
          this.beams.push({
            x0: startX,
            y0: startY,
            x1: ix,
            y1: iy,
            color: intensity > 1.1 ? '#ff4d6d' : '#ff6b4a',
            intensity,
          });
          break;
        }

        const idx = iy * WORLD_WIDTH + ix;
        const hm = matId[idx];
        if (hm !== 0 && hm !== laserId) {
          if (hm === lensId && !refracted) {
            // Refract slightly downward/converge through lens and amplify density
            this.beams.push({
              x0: startX,
              y0: startY,
              x1: ix,
              y1: iy,
              color: intensity > 1.1 ? '#ff4d6d' : '#ff6b4a',
              intensity,
            });
            startX = ix;
            startY = iy;
            dy = 0.24;
            intensity = Math.min(2.2, intensity * 1.45);
            refracted = true;
            rx += dx * 4;
            ry += dy * 4;
            continue;
          }

          if (hm === fluoriteId) {
            energy[idx] = 255;
            grid.markDirty(ix, iy);
          } else if (hm === solarId) {
            charge[idx] = 255;
            grid.markDirty(ix, iy);
          }

          const opac = registry.opacity[hm];
          if (opac > 0.35 && hm !== lensId) {
            // Deposit coherent thermal beam energy on struck target
            temp[idx] = Math.min(3400, temp[idx] + 32 * intensity);
            grid.markDirty(ix, iy);
            this.focusHeatEvents++;
            this.beams.push({
              x0: startX,
              y0: startY,
              x1: ix,
              y1: iy,
              color: intensity > 1.1 ? '#ff3e66' : '#ff6b4a',
              intensity,
            });
            break;
          }
        }

        rx += dx;
        ry += dy;
        if (s === maxSteps - 1) {
          this.beams.push({
            x0: startX,
            y0: startY,
            x1: Math.round(rx),
            y1: Math.round(ry),
            color: intensity > 1.1 ? '#ff3e66' : '#ff6b4a',
            intensity,
          });
        }
      }
    }
  }
}
