import { ElementRegistry } from '../elements/registry';

export const WORLD_WIDTH = 896;
export const WORLD_HEIGHT = 512;
export const WORLD_CELLS = WORLD_WIDTH * WORLD_HEIGHT; // 458,752

export const CHUNK_SIZE = 64;
export const CHUNKS_X = WORLD_WIDTH / CHUNK_SIZE;  // 14
export const CHUNKS_Y = WORLD_HEIGHT / CHUNK_SIZE; // 8
export const CHUNK_COUNT = CHUNKS_X * CHUNKS_Y;    // 112

export const AMBIENT_TEMP = 20.0;

export type SymmetryMode = 'none' | 'x' | 'y' | 'xy';
export type StencilShape = 'circle' | 'square' | 'ring' | 'triangle' | 'box';

export class WorldGrid {
  public readonly width = WORLD_WIDTH;
  public readonly height = WORLD_HEIGHT;
  public readonly size = WORLD_CELLS;

  // Structure-of-Arrays cell storage (WASM-ready flat buffers)
  public readonly matId = new Uint16Array(WORLD_CELLS);
  public readonly temp = new Float32Array(WORLD_CELLS);
  public readonly vx = new Float32Array(WORLD_CELLS);
  public readonly vy = new Float32Array(WORLD_CELLS);
  public readonly colorVar = new Uint8Array(WORLD_CELLS);
  public readonly life = new Uint8Array(WORLD_CELLS);
  public readonly charge = new Uint8Array(WORLD_CELLS);
  public readonly ph = new Uint8Array(WORLD_CELLS);
  public readonly energy = new Uint8Array(WORLD_CELLS);
  public readonly clock = new Uint8Array(WORLD_CELLS);
  public readonly rigidMask = new Uint8Array(WORLD_CELLS);
  public readonly frozenMask = new Uint8Array(WORLD_CELLS);

  // Double-buffered dirty rectangles per 64x64 chunk
  public dirtyMinX = new Int16Array(CHUNK_COUNT);
  public dirtyMinY = new Int16Array(CHUNK_COUNT);
  public dirtyMaxX = new Int16Array(CHUNK_COUNT);
  public dirtyMaxY = new Int16Array(CHUNK_COUNT);

  public nextMinX = new Int16Array(CHUNK_COUNT);
  public nextMinY = new Int16Array(CHUNK_COUNT);
  public nextMaxX = new Int16Array(CHUNK_COUNT);
  public nextMaxY = new Int16Array(CHUNK_COUNT);

  public activeChunks = 0;
  public activeParticles = 0;
  public tickCount = 0;

  private rngState = 0x9e3779b9;

  constructor(public readonly registry: ElementRegistry) {
    this.clear();
  }

  public fastRand(): number {
    let x = this.rngState | 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rngState = x;
    return (x >>> 0) / 4294967296;
  }

  public fastRandInt(maxExclusive: number): number {
    return (this.fastRand() * maxExclusive) | 0;
  }

  public clear(): void {
    this.matId.fill(0);
    this.temp.fill(AMBIENT_TEMP);
    this.vx.fill(0);
    this.vy.fill(0);
    this.life.fill(0);
    this.charge.fill(0);
    this.ph.fill(70);
    this.energy.fill(0);
    this.clock.fill(0);
    this.rigidMask.fill(0);
    this.frozenMask.fill(0);
    for (let i = 0; i < WORLD_CELLS; i++) {
      this.colorVar[i] = (this.fastRand() * 255) | 0;
    }
    this.resetDirtyBuffers();
    this.markAllDirty();
    this.swapDirtyBuffers();
  }

  public resetDirtyBuffers(): void {
    for (let c = 0; c < CHUNK_COUNT; c++) {
      this.dirtyMinX[c] = CHUNK_SIZE;
      this.dirtyMinY[c] = CHUNK_SIZE;
      this.dirtyMaxX[c] = -1;
      this.dirtyMaxY[c] = -1;
      this.nextMinX[c] = CHUNK_SIZE;
      this.nextMinY[c] = CHUNK_SIZE;
      this.nextMaxX[c] = -1;
      this.nextMaxY[c] = -1;
    }
  }

  public markAllDirty(): void {
    for (let c = 0; c < CHUNK_COUNT; c++) {
      this.nextMinX[c] = 0;
      this.nextMinY[c] = 0;
      this.nextMaxX[c] = CHUNK_SIZE - 1;
      this.nextMaxY[c] = CHUNK_SIZE - 1;
    }
  }

  public swapDirtyBuffers(): void {
    let active = 0;
    for (let c = 0; c < CHUNK_COUNT; c++) {
      const minX = this.nextMinX[c];
      const maxX = this.nextMaxX[c];
      this.dirtyMinX[c] = minX;
      this.dirtyMinY[c] = this.nextMinY[c];
      this.dirtyMaxX[c] = maxX;
      this.dirtyMaxY[c] = this.nextMaxY[c];
      if (minX <= maxX) active++;
      this.nextMinX[c] = CHUNK_SIZE;
      this.nextMinY[c] = CHUNK_SIZE;
      this.nextMaxX[c] = -1;
      this.nextMaxY[c] = -1;
    }
    this.activeChunks = active;
  }

  public markDirty(x: number, y: number): void {
    if (x < 0 || x >= WORLD_WIDTH || y < 0 || y >= WORLD_HEIGHT) return;
    const cx = x >> 6;
    const cy = y >> 6;
    const lx = x & 63;
    const ly = y & 63;

    this.expandChunkDirty(cx, cy, lx - 1, ly - 1, lx + 1, ly + 1);
    if (lx <= 1 && cx > 0) this.expandChunkDirty(cx - 1, cy, CHUNK_SIZE - 2, ly - 1, CHUNK_SIZE - 1, ly + 1);
    if (lx >= CHUNK_SIZE - 2 && cx < CHUNKS_X - 1) this.expandChunkDirty(cx + 1, cy, 0, ly - 1, 1, ly + 1);
    if (ly <= 1 && cy > 0) this.expandChunkDirty(cx, cy - 1, lx - 1, CHUNK_SIZE - 2, lx + 1, CHUNK_SIZE - 1);
    if (ly >= CHUNK_SIZE - 2 && cy < CHUNKS_Y - 1) this.expandChunkDirty(cx, cy + 1, lx - 1, 0, lx + 1, 1);
  }

  private expandChunkDirty(
    cx: number,
    cy: number,
    x0: number,
    y0: number,
    x1: number,
    y1: number
  ): void {
    const c = cy * CHUNKS_X + cx;
    const clX0 = x0 < 0 ? 0 : x0;
    const clY0 = y0 < 0 ? 0 : y0;
    const clX1 = x1 >= CHUNK_SIZE ? CHUNK_SIZE - 1 : x1;
    const clY1 = y1 >= CHUNK_SIZE ? CHUNK_SIZE - 1 : y1;
    if (clX0 < this.nextMinX[c]) this.nextMinX[c] = clX0;
    if (clY0 < this.nextMinY[c]) this.nextMinY[c] = clY0;
    if (clX1 > this.nextMaxX[c]) this.nextMaxX[c] = clX1;
    if (clY1 > this.nextMaxY[c]) this.nextMaxY[c] = clY1;
  }

  public inBounds(x: number, y: number): boolean {
    return x >= 0 && x < WORLD_WIDTH && y >= 0 && y < WORLD_HEIGHT;
  }

  public setCell(x: number, y: number, id: number, tempOverride?: number): void {
    if (x < 0 || x >= WORLD_WIDTH || y < 0 || y >= WORLD_HEIGHT) return;
    const idx = y * WORLD_WIDTH + x;
    if (this.rigidMask[idx] !== 0) return;

    this.matId[idx] = id;
    this.temp[idx] = tempOverride !== undefined ? tempOverride : this.registry.defaultTemp[id];
    this.vx[idx] = 0;
    this.vy[idx] = 0;
    this.charge[idx] = 0;
    this.ph[idx] = this.registry.defaultPh[id];
    this.energy[idx] = 0;
    this.clock[idx] = this.tickCount & 1;

    const decay = this.registry.lifeDecay[id];
    this.life[idx] = decay > 0 ? Math.max(1, (decay * (0.7 + this.fastRand() * 0.5)) | 0) : 0;

    // Slight natural grain variation for rendered appearance
    this.colorVar[idx] = (this.fastRand() * 255) | 0;
    this.markDirty(x, y);
  }

  public setCellByKey(x: number, y: number, key: string, tempOverride?: number): void {
    const id = this.registry.getId(key);
    this.setCell(x, y, id, tempOverride);
  }

  public swapCells(i1: number, x1: number, y1: number, i2: number, x2: number, y2: number): void {
    const m = this.matId[i1];
    const t = this.temp[i1];
    const vx = this.vx[i1];
    const vy = this.vy[i1];
    const cv = this.colorVar[i1];
    const lf = this.life[i1];
    const ch = this.charge[i1];
    const ph = this.ph[i1];
    const en = this.energy[i1];

    this.matId[i1] = this.matId[i2];
    this.temp[i1] = this.temp[i2];
    this.vx[i1] = this.vx[i2];
    this.vy[i1] = this.vy[i2];
    this.colorVar[i1] = this.colorVar[i2];
    this.life[i1] = this.life[i2];
    this.charge[i1] = this.charge[i2];
    this.ph[i1] = this.ph[i2];
    this.energy[i1] = this.energy[i2];
    this.clock[i1] = this.tickCount & 1;

    this.matId[i2] = m;
    this.temp[i2] = t;
    this.vx[i2] = vx;
    this.vy[i2] = vy;
    this.colorVar[i2] = cv;
    this.life[i2] = lf;
    this.charge[i2] = ch;
    this.ph[i2] = ph;
    this.energy[i2] = en;
    this.clock[i2] = this.tickCount & 1;

    this.markDirty(x1, y1);
    this.markDirty(x2, y2);
  }

  public getSymmetricPoints(cx: number, cy: number, symmetry: SymmetryMode): Array<[number, number]> {
    const mx = WORLD_WIDTH - 1 - cx;
    const my = WORLD_HEIGHT - 1 - cy;
    if (symmetry === 'x') return [[cx, cy], [mx, cy]];
    if (symmetry === 'y') return [[cx, cy], [cx, my]];
    if (symmetry === 'xy') return [[cx, cy], [mx, cy], [cx, my], [mx, my]];
    return [[cx, cy]];
  }

  public paintBrush(
    cx: number,
    cy: number,
    radius: number,
    matId: number,
    shape: StencilShape = 'circle',
    replaceExisting = false,
    symmetry: SymmetryMode = 'none'
  ): void {
    const r = Math.max(0, Math.round(radius));
    const rSq = r * r;
    const innerRingSq = r >= 2 ? (r - 1.6) * (r - 1.6) : -1;
    const isAir = matId === 0;
    const state = this.registry.stateCode[matId];
    const pts = this.getSymmetricPoints(cx, cy, symmetry);

    for (const [px, py] of pts) {
      for (let dy = -r; dy <= r; dy++) {
        const y = py + dy;
        if (y < 0 || y >= WORLD_HEIGHT) continue;
        for (let dx = -r; dx <= r; dx++) {
          const x = px + dx;
          if (x < 0 || x >= WORLD_WIDTH) continue;

          if (shape === 'circle') {
            if (dx * dx + dy * dy > rSq) continue;
          } else if (shape === 'ring') {
            const dSq = dx * dx + dy * dy;
            if (dSq > rSq || (innerRingSq >= 0 && dSq < innerRingSq)) continue;
          } else if (shape === 'box') {
            if (r >= 2 && Math.abs(dx) < r - 1 && Math.abs(dy) < r - 1) continue;
          } else if (shape === 'triangle') {
            if (dy < -r || Math.abs(dx) > (dy + r) * 0.58 + 0.5) continue;
          }

          const idx = y * WORLD_WIDTH + x;
          if (this.rigidMask[idx] !== 0) continue;
          if (isAir || replaceExisting || this.matId[idx] === 0) {
            // Slight organic scatter for powders/gases/fire if radius > 2
            if (!isAir && r >= 3 && (state === 3 || state === 4) && shape !== 'ring' && shape !== 'box' && this.fastRand() < 0.35) {
              continue;
            }
            this.setCell(x, y, matId);
          }
        }
      }
    }
  }

  public paintLine(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    radius: number,
    matId: number,
    shape: StencilShape = 'circle',
    replaceExisting = false,
    symmetry: SymmetryMode = 'none'
  ): void {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy)));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const px = Math.round(x0 + dx * t);
      const py = Math.round(y0 + dy * t);
      this.paintBrush(px, py, radius, matId, shape, replaceExisting, symmetry);
    }
  }

  public floodFill(startX: number, startY: number, newMatId: number, maxCells = 12000): number {
    if (!this.inBounds(startX, startY)) return 0;
    const startIdx = startY * WORLD_WIDTH + startX;
    const targetMat = this.matId[startIdx];
    if (targetMat === newMatId) return 0;

    const stack = new Int32Array(maxCells);
    const visited = new Uint8Array(WORLD_CELLS);
    let sp = 0;
    stack[sp++] = startIdx;
    visited[startIdx] = 1;
    let filled = 0;

    while (sp > 0 && filled < maxCells) {
      const idx = stack[--sp];
      const x = idx % WORLD_WIDTH;
      const y = (idx / WORLD_WIDTH) | 0;
      if (this.rigidMask[idx] === 0) {
        this.setCell(x, y, newMatId);
        filled++;
      }

      if (x > 0) {
        const n = idx - 1;
        if (!visited[n] && this.matId[n] === targetMat) {
          visited[n] = 1;
          if (sp < maxCells) stack[sp++] = n;
        }
      }
      if (x < WORLD_WIDTH - 1) {
        const n = idx + 1;
        if (!visited[n] && this.matId[n] === targetMat) {
          visited[n] = 1;
          if (sp < maxCells) stack[sp++] = n;
        }
      }
      if (y > 0) {
        const n = idx - WORLD_WIDTH;
        if (!visited[n] && this.matId[n] === targetMat) {
          visited[n] = 1;
          if (sp < maxCells) stack[sp++] = n;
        }
      }
      if (y < WORLD_HEIGHT - 1) {
        const n = idx + WORLD_WIDTH;
        if (!visited[n] && this.matId[n] === targetMat) {
          visited[n] = 1;
          if (sp < maxCells) stack[sp++] = n;
        }
      }
    }
    return filled;
  }

  public applyThermalBrush(cx: number, cy: number, radius: number, deltaTemp: number): void {
    const r = Math.max(1, Math.round(radius));
    const rSq = r * r;
    for (let dy = -r; dy <= r; dy++) {
      const y = cy + dy;
      if (y < 0 || y >= WORLD_HEIGHT) continue;
      for (let dx = -r; dx <= r; dx++) {
        const x = cx + dx;
        if (x < 0 || x >= WORLD_WIDTH) continue;
        if (dx * dx + dy * dy > rSq) continue;
        const idx = y * WORLD_WIDTH + x;
        const nextT = Math.max(-260, Math.min(5500, this.temp[idx] + deltaTemp));
        this.temp[idx] = nextT;
        this.markDirty(x, y);
      }
    }
  }

  public paintFreezeZone(
    cx: number,
    cy: number,
    radius: number,
    freeze = true,
    symmetry: SymmetryMode = 'none'
  ): void {
    const r = Math.max(1, Math.round(radius));
    const rSq = r * r;
    const val = freeze ? 1 : 0;
    const pts = this.getSymmetricPoints(cx, cy, symmetry);
    for (const [px, py] of pts) {
      for (let dy = -r; dy <= r; dy++) {
        const y = py + dy;
        if (y < 0 || y >= WORLD_HEIGHT) continue;
        for (let dx = -r; dx <= r; dx++) {
          const x = px + dx;
          if (x < 0 || x >= WORLD_WIDTH) continue;
          if (dx * dx + dy * dy > rSq) continue;
          const idx = y * WORLD_WIDTH + x;
          this.frozenMask[idx] = val;
          this.markDirty(x, y);
        }
      }
    }
  }
}
