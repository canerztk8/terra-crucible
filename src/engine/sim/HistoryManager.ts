import {
  decodeRleU16,
  decodeSparseTemp,
  encodeRleU16,
  encodeSparseTemp,
} from '../wasm/rleWorker';
import { WORLD_CELLS, WorldGrid } from './WorldGrid';

export interface HistorySnapshot {
  matRle: number[];
  tempSparse: number[];
  frozenIndices: number[];
  tickCount: number;
}

const MAX_HISTORY_STEPS = 20;

function captureSnapshot(grid: WorldGrid, ambient = 20): HistorySnapshot {
  const frozenIndices: number[] = [];
  for (let i = 0; i < grid.frozenMask.length; i++) {
    if (grid.frozenMask[i] !== 0) frozenIndices.push(i);
  }
  return {
    matRle: encodeRleU16(grid.matId),
    tempSparse: encodeSparseTemp(grid.temp, ambient),
    frozenIndices,
    tickCount: grid.tickCount,
  };
}

function applySnapshot(grid: WorldGrid, snap: HistorySnapshot, ambient = 20): void {
  const decodedMat = decodeRleU16(snap.matRle, WORLD_CELLS);
  grid.matId.set(decodedMat);
  decodeSparseTemp(snap.tempSparse, grid.temp, ambient);
  grid.vx.fill(0);
  grid.vy.fill(0);
  grid.charge.fill(0);
  grid.life.fill(0);
  grid.energy.fill(0);
  grid.rigidMask.fill(0);
  grid.frozenMask.fill(0);
  for (const idx of snap.frozenIndices) {
    if (idx >= 0 && idx < WORLD_CELLS) grid.frozenMask[idx] = 1;
  }
  const reg = grid.registry;
  for (let i = 0; i < WORLD_CELLS; i++) {
    const m = grid.matId[i];
    grid.ph[i] = reg.defaultPh[m];
    const decay = reg.lifeDecay[m];
    if (decay > 0) grid.life[i] = decay;
  }
  grid.tickCount = snap.tickCount;
  grid.markAllDirty();
}

export class HistoryManager {
  private undoStack: HistorySnapshot[] = [];
  private redoStack: HistorySnapshot[] = [];

  public clear(): void {
    this.undoStack.length = 0;
    this.redoStack.length = 0;
  }

  public get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  public get undoCount(): number {
    return this.undoStack.length;
  }

  public get redoCount(): number {
    return this.redoStack.length;
  }

  public pushSnapshot(grid: WorldGrid, ambient = 20): void {
    const snap = captureSnapshot(grid, ambient);
    this.undoStack.push(snap);
    if (this.undoStack.length > MAX_HISTORY_STEPS) {
      this.undoStack.shift();
    }
    this.redoStack.length = 0;
  }

  public undo(grid: WorldGrid, ambient = 20): boolean {
    const prev = this.undoStack.pop();
    if (!prev) return false;
    this.redoStack.push(captureSnapshot(grid, ambient));
    if (this.redoStack.length > MAX_HISTORY_STEPS) {
      this.redoStack.shift();
    }
    applySnapshot(grid, prev, ambient);
    return true;
  }

  public redo(grid: WorldGrid, ambient = 20): boolean {
    const next = this.redoStack.pop();
    if (!next) return false;
    this.undoStack.push(captureSnapshot(grid, ambient));
    if (this.undoStack.length > MAX_HISTORY_STEPS) {
      this.undoStack.shift();
    }
    applySnapshot(grid, next, ambient);
    return true;
  }
}
