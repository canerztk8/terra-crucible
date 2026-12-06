import { WORLD_HEIGHT, WORLD_WIDTH, WorldGrid } from './WorldGrid';
import { sharedWasmAccelerator } from '../wasm/WasmAccelerator';

export const PRESSURE_SCALE = 4;
export const PRESSURE_W = WORLD_WIDTH / PRESSURE_SCALE;  // 128
export const PRESSURE_H = WORLD_HEIGHT / PRESSURE_SCALE; // 80
export const PRESSURE_CELLS = PRESSURE_W * PRESSURE_H;   // 10,240

export class PressureField {
  public readonly width = PRESSURE_W;
  public readonly height = PRESSURE_H;

  public vx = new Float32Array(PRESSURE_CELLS);
  public vy = new Float32Array(PRESSURE_CELLS);
  public vxTmp = new Float32Array(PRESSURE_CELLS);
  public vyTmp = new Float32Array(PRESSURE_CELLS);
  public pressure = new Float32Array(PRESSURE_CELLS);
  public div = new Float32Array(PRESSURE_CELLS);
  public solid = new Uint8Array(PRESSURE_CELLS);
  private curl = new Float32Array(PRESSURE_CELLS);
  public shock = new Float32Array(PRESSURE_CELLS);
  private shockPrev = new Float32Array(PRESSURE_CELLS);
  private shockNext = new Float32Array(PRESSURE_CELLS);

  public clear(): void {
    this.vx.fill(0);
    this.vy.fill(0);
    this.vxTmp.fill(0);
    this.vyTmp.fill(0);
    this.pressure.fill(0);
    this.div.fill(0);
    this.solid.fill(0);
    this.curl.fill(0);
    this.shock.fill(0);
    this.shockPrev.fill(0);
    this.shockNext.fill(0);
  }

  public addImpulse(
    simX: number,
    simY: number,
    radiusSim: number,
    pressureDelta: number,
    pushVx = 0,
    pushVy = 0
  ): void {
    const gx = Math.round(simX / PRESSURE_SCALE);
    const gy = Math.round(simY / PRESSURE_SCALE);
    const gr = Math.max(1, Math.ceil(radiusSim / PRESSURE_SCALE));
    const rSq = gr * gr;

    for (let dy = -gr; dy <= gr; dy++) {
      const y = gy + dy;
      if (y < 1 || y >= PRESSURE_H - 1) continue;
      for (let dx = -gr; dx <= gr; dx++) {
        const x = gx + dx;
        if (x < 1 || x >= PRESSURE_W - 1) continue;
        const dSq = dx * dx + dy * dy;
        if (dSq > rSq) continue;
        const idx = y * PRESSURE_W + x;
        const falloff = 1 - Math.sqrt(dSq) / (gr + 0.5);
        this.pressure[idx] = Math.max(-256, Math.min(256, this.pressure[idx] + pressureDelta * falloff));
        const dist = Math.sqrt(dSq) || 1;
        this.vx[idx] += ((dx / dist) * pressureDelta * 0.45 + pushVx) * falloff;
        this.vy[idx] += ((dy / dist) * pressureDelta * 0.45 + pushVy) * falloff;
      }
    }
  }

  public sampleWindAt(simX: number, simY: number): [number, number, number] {
    const gx = Math.max(0, Math.min(PRESSURE_W - 1, (simX / PRESSURE_SCALE) | 0));
    const gy = Math.max(0, Math.min(PRESSURE_H - 1, (simY / PRESSURE_SCALE) | 0));
    const idx = gy * PRESSURE_W + gx;
    return [this.vx[idx], this.vy[idx], this.pressure[idx]];
  }

  public step(grid: WorldGrid): void {
    const { registry, matId, temp } = grid;

    // 1. Sample coarse solid blocking & thermal updrafts from 4x4 cell blocks
    for (let gy = 0; gy < PRESSURE_H; gy++) {
      const sy = gy * PRESSURE_SCALE + 1;
      for (let gx = 0; gx < PRESSURE_W; gx++) {
        const sx = gx * PRESSURE_SCALE + 1;
        const wIdx0 = sy * WORLD_WIDTH + sx;
        const wIdx1 = wIdx0 + 2;
        const wIdx2 = wIdx0 + WORLD_WIDTH * 2;
        const wIdx3 = wIdx2 + 2;

        const m0 = matId[wIdx0];
        const m1 = matId[wIdx1];
        const m2 = matId[wIdx2];
        const m3 = matId[wIdx3];

        let solidCnt = 0;
        if (registry.stateCode[m0] <= 1 && m0 !== 0) solidCnt++;
        if (registry.stateCode[m1] <= 1 && m1 !== 0) solidCnt++;
        if (registry.stateCode[m2] <= 1 && m2 !== 0) solidCnt++;
        if (registry.stateCode[m3] <= 1 && m3 !== 0) solidCnt++;

        const gIdx = gy * PRESSURE_W + gx;
        this.solid[gIdx] = solidCnt >= 3 ? 1 : 0;

        if (solidCnt < 3) {
          const avgT = (temp[wIdx0] + temp[wIdx1] + temp[wIdx2] + temp[wIdx3]) * 0.25;
          if (avgT > 110) {
            // Hot air thermal buoyancy rises (-Y)
            this.vy[gIdx] -= Math.min(0.6, (avgT - 110) * 0.00035);
          } else if (avgT < -20) {
            this.vy[gIdx] += Math.min(0.3, (-20 - avgT) * 0.0005);
          }
        } else {
          this.vx[gIdx] *= 0.2;
          this.vy[gIdx] *= 0.2;
        }
      }
    }

    // 2. Compute divergence & relax pressure (4-iteration Gauss-Seidel)
    for (let y = 1; y < PRESSURE_H - 1; y++) {
      for (let x = 1; x < PRESSURE_W - 1; x++) {
        const i = y * PRESSURE_W + x;
        if (this.solid[i]) {
          this.div[i] = 0;
          continue;
        }
        this.div[i] =
          -0.5 * (this.vx[i + 1] - this.vx[i - 1] + this.vy[i + PRESSURE_W] - this.vy[i - PRESSURE_W]);
      }
    }

    if (
      !sharedWasmAccelerator.runPressureJacobi(
        this.pressure,
        this.div,
        this.solid,
        PRESSURE_W,
        PRESSURE_H,
        4
      )
    ) {
      for (let iter = 0; iter < 4; iter++) {
        for (let y = 1; y < PRESSURE_H - 1; y++) {
          for (let x = 1; x < PRESSURE_W - 1; x++) {
            const i = y * PRESSURE_W + x;
            if (this.solid[i]) continue;
            const pSum =
              this.pressure[i - 1] +
              this.pressure[i + 1] +
              this.pressure[i - PRESSURE_W] +
              this.pressure[i + PRESSURE_W];
            this.pressure[i] = (this.div[i] + pSum) * 0.25 * 0.992;
          }
        }
      }
    }

    // 3. Apply pressure gradient to velocity
    for (let y = 1; y < PRESSURE_H - 1; y++) {
      for (let x = 1; x < PRESSURE_W - 1; x++) {
        const i = y * PRESSURE_W + x;
        if (this.solid[i]) continue;
        this.vx[i] -= 0.5 * (this.pressure[i + 1] - this.pressure[i - 1]);
        this.vy[i] -= 0.5 * (this.pressure[i + PRESSURE_W] - this.pressure[i - PRESSURE_W]);
      }
    }

    // 4. Semi-Lagrangian velocity advection + gentle air damping
    for (let y = 1; y < PRESSURE_H - 1; y++) {
      for (let x = 1; x < PRESSURE_W - 1; x++) {
        const i = y * PRESSURE_W + x;
        if (this.solid[i]) {
          this.vxTmp[i] = 0;
          this.vyTmp[i] = 0;
          continue;
        }
        const sx = Math.max(0.5, Math.min(PRESSURE_W - 1.5, x - this.vx[i] * 0.6));
        const sy = Math.max(0.5, Math.min(PRESSURE_H - 1.5, y - this.vy[i] * 0.6));
        const x0 = sx | 0;
        const y0 = sy | 0;
        const tx = sx - x0;
        const ty = sy - y0;
        const i00 = y0 * PRESSURE_W + x0;
        const i10 = i00 + 1;
        const i01 = i00 + PRESSURE_W;
        const i11 = i01 + 1;

        const nvx =
          (this.vx[i00] * (1 - tx) + this.vx[i10] * tx) * (1 - ty) +
          (this.vx[i01] * (1 - tx) + this.vx[i11] * tx) * ty;
        const nvy =
          (this.vy[i00] * (1 - tx) + this.vy[i10] * tx) * (1 - ty) +
          (this.vy[i01] * (1 - tx) + this.vy[i11] * tx) * ty;

        this.vxTmp[i] = Math.max(-18, Math.min(18, nvx * 0.965));
        this.vyTmp[i] = Math.max(-18, Math.min(18, nvy * 0.965));
      }
    }

    const tmpX = this.vx;
    this.vx = this.vxTmp;
    this.vxTmp = tmpX;
    const tmpY = this.vy;
    this.vy = this.vyTmp;
    this.vyTmp = tmpY;

    // 5. Vorticity Confinement (#6) to preserve swirling turbulent eddies
    for (let y = 1; y < PRESSURE_H - 1; y++) {
      for (let x = 1; x < PRESSURE_W - 1; x++) {
        const i = y * PRESSURE_W + x;
        if (this.solid[i]) {
          this.curl[i] = 0;
          continue;
        }
        const dvydx = 0.5 * (this.vy[i + 1] - this.vy[i - 1]);
        const dvxdy = 0.5 * (this.vx[i + PRESSURE_W] - this.vx[i - PRESSURE_W]);
        this.curl[i] = dvydx - dvxdy;
      }
    }
    const vortStrength = 0.28;
    for (let y = 2; y < PRESSURE_H - 2; y++) {
      for (let x = 2; x < PRESSURE_W - 2; x++) {
        const i = y * PRESSURE_W + x;
        if (this.solid[i]) continue;
        const etaX = 0.5 * (Math.abs(this.curl[i + 1]) - Math.abs(this.curl[i - 1]));
        const etaY = 0.5 * (Math.abs(this.curl[i + PRESSURE_W]) - Math.abs(this.curl[i - PRESSURE_W]));
        const len = Math.hypot(etaX, etaY);
        if (len > 1e-4) {
          const nx = etaX / len;
          const ny = etaY / len;
          const w = this.curl[i];
          this.vx[i] = Math.max(-18, Math.min(18, this.vx[i] + ny * w * vortStrength));
          this.vy[i] = Math.max(-18, Math.min(18, this.vy[i] - nx * w * vortStrength));
        }
      }
    }

    // 6. Damped 2D Acoustic Shockwave Solver (#5) reflecting off solid walls
    for (let y = 1; y < PRESSURE_H - 1; y++) {
      for (let x = 1; x < PRESSURE_W - 1; x++) {
        const i = y * PRESSURE_W + x;
        if (this.solid[i]) {
          this.shockNext[i] = 0;
          continue;
        }
        const cur = this.shock[i];
        const sL = this.solid[i - 1] ? cur : this.shock[i - 1];
        const sR = this.solid[i + 1] ? cur : this.shock[i + 1];
        const sU = this.solid[i - PRESSURE_W] ? cur : this.shock[i - PRESSURE_W];
        const sD = this.solid[i + PRESSURE_W] ? cur : this.shock[i + PRESSURE_W];
        const nextVal = (0.25 * (sL + sR + sU + sD) + cur - this.shockPrev[i]) * 0.92;
        this.shockNext[i] = Math.max(-256, Math.min(256, nextVal));
      }
    }
    const prevRef = this.shockPrev;
    this.shockPrev = this.shock;
    this.shock = this.shockNext;
    this.shockNext = prevRef;
  }

  public addShockwave(simX: number, simY: number, radiusSim: number, amplitude: number): void {
    const gx = Math.round(simX / PRESSURE_SCALE);
    const gy = Math.round(simY / PRESSURE_SCALE);
    const gr = Math.max(1, Math.ceil(radiusSim / PRESSURE_SCALE));
    const rSq = gr * gr;
    for (let dy = -gr; dy <= gr; dy++) {
      const y = gy + dy;
      if (y < 1 || y >= PRESSURE_H - 1) continue;
      for (let dx = -gr; dx <= gr; dx++) {
        const x = gx + dx;
        if (x < 1 || x >= PRESSURE_W - 1) continue;
        const dSq = dx * dx + dy * dy;
        if (dSq > rSq) continue;
        const i = y * PRESSURE_W + x;
        if (this.solid[i]) continue;
        const falloff = 1 - Math.sqrt(dSq) / (gr + 0.5);
        this.shock[i] = Math.max(-256, Math.min(256, this.shock[i] + amplitude * falloff));
      }
    }
  }

  public sampleShockAt(simX: number, simY: number): number {
    const gx = Math.max(0, Math.min(PRESSURE_W - 1, Math.round(simX / PRESSURE_SCALE)));
    const gy = Math.max(0, Math.min(PRESSURE_H - 1, Math.round(simY / PRESSURE_SCALE)));
    return Math.abs(this.shock[gy * PRESSURE_W + gx]);
  }

  public samplePressureAt(simX: number, simY: number): number {
    const gx = Math.max(0, Math.min(PRESSURE_W - 1, Math.round(simX / PRESSURE_SCALE)));
    const gy = Math.max(0, Math.min(PRESSURE_H - 1, Math.round(simY / PRESSURE_SCALE)));
    return this.pressure[gy * PRESSURE_W + gx];
  }
}
