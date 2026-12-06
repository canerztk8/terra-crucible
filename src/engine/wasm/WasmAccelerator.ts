import { KERNEL_WASM_BASE64, KERNEL_WASM_BYTE_LENGTH } from './kernelWasmBase64';
import { WORLD_CELLS, WORLD_HEIGHT, WORLD_WIDTH } from '../sim/WorldGrid';

interface TerraWasmExports {
  memory: WebAssembly.Memory;
  get_scratch_ptr: () => number;
  get_scratch_len: () => number;
  pressure_jacobi_step: (
    pOff: number,
    divOff: number,
    solidOff: number,
    w: number,
    h: number,
    iters: number
  ) => void;
  diffuse_temp_chunk: (
    tempOff: number,
    condOff: number,
    specOff: number,
    matOff: number,
    w: number,
    h: number,
    minX: number,
    minY: number,
    maxX: number,
    maxY: number
  ) => void;
}

// Byte offsets inside the 4 MiB aligned WASM scratch arena
const P_OFF = 0;                 // 32,768 * f32 (131,072 bytes)
const DIV_OFF = 131072;          // 32,768 * f32 (131,072 bytes)
const SOLID_OFF = 262144;        // 32,768 * u8  (32,768 bytes)

const TEMP_OFF = 524288;         // WORLD_CELLS * f32 (1,835,008 bytes)
const MAT_OFF = 2359296;         // WORLD_CELLS * u16 (917,504 bytes)
const COND_OFF = 3276800;        // 512 * f32 (2,048 bytes)
const SPEC_OFF = 3278848;        // 512 * f32 (2,048 bytes)

const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_LUT = new Int16Array(128).fill(-1);
for (let i = 0; i < B64_CHARS.length; i++) {
  B64_LUT[B64_CHARS.charCodeAt(i)] = i;
}

function decodeBase64ToBytes(b64: string): Uint8Array {
  if (typeof globalThis.atob === 'function') {
    const bin = globalThis.atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  }
  const clean = b64.replace(/=+$/, '');
  const out = new Uint8Array((clean.length * 3) >> 2);
  let p = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = B64_LUT[clean.charCodeAt(i) & 127];
    const b = B64_LUT[clean.charCodeAt(i + 1) & 127];
    const c = i + 2 < clean.length ? B64_LUT[clean.charCodeAt(i + 2) & 127] : 0;
    const d = i + 3 < clean.length ? B64_LUT[clean.charCodeAt(i + 3) & 127] : 0;
    const triple = (a << 18) | (b << 12) | (c << 6) | d;
    if (p < out.length) out[p++] = (triple >> 16) & 255;
    if (p < out.length) out[p++] = (triple >> 8) & 255;
    if (p < out.length) out[p++] = triple & 255;
  }
  return out;
}

export class WasmAccelerator {
  private exports: TerraWasmExports | null = null;
  private basePtr = 0;
  private scratchLen = 0;
  public backend: 'rust-wasm' | 'ts-fallback' = 'ts-fallback';
  public readonly wasmBytes = KERNEL_WASM_BYTE_LENGTH;

  constructor() {
    this.initSyncOrAsync();
  }

  public get isReady(): boolean {
    return this.exports !== null;
  }

  private bindInstance(instance: WebAssembly.Instance): void {
    const exp = instance.exports as unknown as TerraWasmExports;
    if (!exp || typeof exp.get_scratch_ptr !== 'function') return;
    this.exports = exp;
    this.basePtr = exp.get_scratch_ptr();
    this.scratchLen = exp.get_scratch_len();
    this.backend = 'rust-wasm';
  }

  private initSyncOrAsync(): void {
    try {
      const bytes = decodeBase64ToBytes(KERNEL_WASM_BASE64);
      // Chrome permits synchronous compilation up to 4 KiB; our compiled kernel is 1.1 KiB
      if (bytes.byteLength <= 4096 && typeof WebAssembly !== 'undefined') {
        const mod = new WebAssembly.Module(bytes as unknown as BufferSource);
        const inst = new WebAssembly.Instance(mod);
        this.bindInstance(inst);
        return;
      }
    } catch {
      // Fallback to asynchronous instantiation if synchronous compile is restricted
    }

    if (typeof WebAssembly !== 'undefined') {
      const bytes = decodeBase64ToBytes(KERNEL_WASM_BASE64);
      WebAssembly.instantiate(bytes as unknown as BufferSource)
        .then((res) => this.bindInstance(res.instance))
        .catch(() => {
          this.backend = 'ts-fallback';
        });
    }
  }

  public runPressureJacobi(
    pressure: Float32Array,
    div: Float32Array,
    solid: Uint8Array,
    w: number,
    h: number,
    iters = 4
  ): boolean {
    const exp = this.exports;
    if (!exp || pressure.length > 32768 || this.basePtr + SOLID_OFF + solid.length > this.basePtr + this.scratchLen) {
      return false;
    }

    const buf = exp.memory.buffer;
    const pView = new Float32Array(buf, this.basePtr + P_OFF, pressure.length);
    const dView = new Float32Array(buf, this.basePtr + DIV_OFF, div.length);
    const sView = new Uint8Array(buf, this.basePtr + SOLID_OFF, solid.length);

    pView.set(pressure);
    dView.set(div);
    sView.set(solid);

    exp.pressure_jacobi_step(P_OFF, DIV_OFF, SOLID_OFF, w, h, iters);
    pressure.set(pView);
    return true;
  }

  public runThermalDiffuseBounds(
    temp: Float32Array,
    thermalCond: Float32Array,
    specificHeat: Float32Array,
    matId: Uint16Array,
    minX = 1,
    minY = 1,
    maxX = WORLD_WIDTH - 2,
    maxY = WORLD_HEIGHT - 2
  ): boolean {
    const exp = this.exports;
    if (!exp || WORLD_CELLS * 4 > TEMP_OFF + 1835008 + 1024) return false;
    const neededEnd = this.basePtr + SPEC_OFF + 512 * 4;
    if (neededEnd > exp.memory.buffer.byteLength) return false;

    const buf = exp.memory.buffer;
    const tView = new Float32Array(buf, this.basePtr + TEMP_OFF, WORLD_CELLS);
    const mView = new Uint16Array(buf, this.basePtr + MAT_OFF, WORLD_CELLS);
    const cView = new Float32Array(buf, this.basePtr + COND_OFF, 512);
    const sView = new Float32Array(buf, this.basePtr + SPEC_OFF, 512);

    tView.set(temp);
    mView.set(matId);
    cView.set(thermalCond.subarray(0, 512));
    sView.set(specificHeat.subarray(0, 512));

    exp.diffuse_temp_chunk(
      TEMP_OFF,
      COND_OFF,
      SPEC_OFF,
      MAT_OFF,
      WORLD_WIDTH,
      WORLD_HEIGHT,
      minX,
      minY,
      maxX,
      maxY
    );

    temp.set(tView);
    return true;
  }
}

export const sharedWasmAccelerator = new WasmAccelerator();
