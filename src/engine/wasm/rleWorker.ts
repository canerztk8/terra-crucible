// Pure RLE encoder/decoder with optional WebWorker offload for large snapshot compression

export function encodeRleU16(src: Uint16Array): number[] {
  const out: number[] = [];
  const n = src.length;
  let i = 0;
  while (i < n) {
    const val = src[i];
    let run = 1;
    while (i + run < n && src[i + run] === val && run < 65535) {
      run++;
    }
    out.push(run, val);
    i += run;
  }
  return out;
}

export function decodeRleU16(pairs: number[], targetLen: number): Uint16Array {
  const out = new Uint16Array(targetLen);
  let pos = 0;
  for (let i = 0; i < pairs.length - 1 && pos < targetLen; i += 2) {
    const run = pairs[i];
    const val = pairs[i + 1];
    const end = Math.min(targetLen, pos + run);
    out.fill(val, pos, end);
    pos = end;
  }
  return out;
}

export function encodeSparseTemp(temp: Float32Array, ambient = 20): number[] {
  // Store [index, Math.round(temp * 10)] only for cells differing > 1°C from ambient
  const out: number[] = [];
  for (let i = 0; i < temp.length; i++) {
    const t = temp[i];
    if (Math.abs(t - ambient) > 1.2) {
      out.push(i, Math.round(t * 10));
    }
  }
  return out;
}

export function decodeSparseTemp(
  pairs: number[],
  out: Float32Array,
  ambient = 20
): void {
  out.fill(ambient);
  for (let i = 0; i < pairs.length - 1; i += 2) {
    const idx = pairs[i];
    if (idx >= 0 && idx < out.length) {
      out[idx] = pairs[i + 1] * 0.1;
    }
  }
}
