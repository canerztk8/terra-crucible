import { ElementRegistry, hexToRgb } from '../elements/registry';
import { SimulationEngine } from '../sim/SimulationEngine';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../sim/WorldGrid';

export interface ForgedPixelAsset {
  name: string;
  width: number;
  height: number;
  matId: Uint16Array;
  rgba: Uint8ClampedArray;
  normalsRgba: Uint8ClampedArray;
  solidCount: number;
}

const CANDIDATE_MATERIAL_KEYS = [
  'oak_wood',
  'pine_wood',
  'iron',
  'steel',
  'copper',
  'brass',
  'glass',
  'cloth',
  'rubber',
  'brick',
  'stone',
  'basalt',
  'sandstone',
  'leaf',
  'amber_led',
  'tungsten_filament',
  'propane',
  'gunpowder',
];

function colorDistanceSq(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  // Perceptual weighted Euclidean RGB distance
  const rm = (r1 + r2) * 0.5;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db;
}

export function classifyColorToMaterial(
  r: number,
  g: number,
  b: number,
  registry: ElementRegistry
): number {
  // High-brightness warm yellow/white -> glowing tungsten/LED
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (lum > 0.85 && r > 220 && g > 200) {
    return registry.getId('tungsten_filament');
  }
  if (r > 210 && g > 130 && g < 200 && b < 90) {
    return registry.getId('amber_led');
  }
  // High-saturation cyan/sky glass
  if (b > 150 && g > 130 && r < 170 && b - r > 35) {
    return registry.getId('glass');
  }
  // Red steel tank shell -> steel (or brick if muted)
  if (r > 155 && g < 85 && b < 80) {
    return registry.getId('steel');
  }

  let bestId = registry.getId('stone');
  let bestDist = Infinity;

  for (const key of CANDIDATE_MATERIAL_KEYS) {
    const el = registry.getByKey(key);
    if (!el) continue;
    for (const hex of el.colors) {
      const [cr, cg, cb] = hexToRgb(hex);
      const d = colorDistanceSq(r, g, b, cr, cg, cb);
      if (d < bestDist) {
        bestDist = d;
        bestId = el.id;
      }
    }
  }
  return bestId;
}

export function computeNormalPreview(
  matId: Uint16Array,
  width: number,
  height: number
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);
  const occ = (x: number, y: number): number => {
    if (x < 0 || x >= width || y < 0 || y >= height) return 0;
    return matId[y * width + x] !== 0 ? 1 : 0;
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const o4 = idx * 4;
      if (matId[idx] === 0) {
        out[o4] = 128;
        out[o4 + 1] = 128;
        out[o4 + 2] = 255;
        out[o4 + 3] = 0;
        continue;
      }
      const nx = occ(x - 1, y) - occ(x + 1, y);
      const ny = occ(x, y - 1) - occ(x, y + 1);
      const nz = 1.4;
      const len = Math.hypot(nx, ny, nz) || 1;
      out[o4] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      out[o4 + 1] = Math.round(((-ny / len) * 0.5 + 0.5) * 255);
      out[o4 + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      out[o4 + 3] = 255;
    }
  }
  return out;
}

export function forgeAssetFromImage(
  img: HTMLImageElement,
  name: string,
  targetWidth: number,
  bgTolerance: number,
  stripCornerBg: boolean,
  registry: ElementRegistry
): ForgedPixelAsset {
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const tmpCanvas = document.createElement('canvas');
  tmpCanvas.width = srcW;
  tmpCanvas.height = srcH;
  const ctx = tmpCanvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0, srcW, srcH);
  const srcData = ctx.getImageData(0, 0, srcW, srcH).data;

  // Detect background key color from top-left pixel
  const bgR = srcData[0];
  const bgG = srcData[1];
  const bgB = srcData[2];
  const tolSq = bgTolerance * bgTolerance * 3;

  const isBg = (i4: number): boolean => {
    if (srcData[i4 + 3] < 40) return true;
    if (!stripCornerBg) return false;
    const dr = srcData[i4] - bgR;
    const dg = srcData[i4 + 1] - bgG;
    const db = srcData[i4 + 2] - bgB;
    return dr * dr + dg * dg + db * db <= tolSq;
  };

  // Auto-crop bounding box of foreground pixels
  let minX = srcW;
  let minY = srcH;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < srcH; y++) {
    for (let x = 0; x < srcW; x++) {
      const i4 = (y * srcW + x) * 4;
      if (!isBg(i4)) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    minX = 0;
    minY = 0;
    maxX = srcW - 1;
    maxY = srcH - 1;
  }

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const w = Math.max(8, Math.min(128, Math.round(targetWidth)));
  const h = Math.max(8, Math.min(128, Math.round((cropH / cropW) * w)));

  const matId = new Uint16Array(w * h);
  const rgba = new Uint8ClampedArray(w * h * 4);
  let solidCount = 0;

  for (let py = 0; py < h; py++) {
    const sy = Math.min(maxY, minY + Math.floor(((py + 0.5) / h) * cropH));
    for (let px = 0; px < w; px++) {
      const sx = Math.min(maxX, minX + Math.floor(((px + 0.5) / w) * cropW));
      const si4 = (sy * srcW + sx) * 4;
      const di = py * w + px;
      const di4 = di * 4;

      if (isBg(si4)) {
        matId[di] = 0;
        rgba[di4 + 3] = 0;
        continue;
      }

      const r = srcData[si4];
      const g = srcData[si4 + 1];
      const b = srcData[si4 + 2];
      const mId = classifyColorToMaterial(r, g, b, registry);
      matId[di] = mId;
      solidCount++;

      // Preview uses crisp quantized material palette color
      const pBase = mId * 4 * 3;
      rgba[di4] = registry.paletteRGB[pBase];
      rgba[di4 + 1] = registry.paletteRGB[pBase + 1];
      rgba[di4 + 2] = registry.paletteRGB[pBase + 2];
      rgba[di4 + 3] = 255;
    }
  }

  const normalsRgba = computeNormalPreview(matId, w, h);
  return { name, width: w, height: h, matId, rgba, normalsRgba, solidCount };
}

export function spawnForgedRigidBody(
  asset: ForgedPixelAsset,
  sim: SimulationEngine,
  x = Math.floor(WORLD_WIDTH * 0.5),
  y = 64
): void {
  if (asset.solidCount < 4) return;
  sim.rigidBodies.addBody(asset.name, asset.width, asset.height, asset.matId, x, y, sim.registry);
  sim.grid.markAllDirty();
}

export function stampForgedTerrain(
  asset: ForgedPixelAsset,
  sim: SimulationEngine,
  cx = Math.floor(WORLD_WIDTH * 0.5),
  cy = Math.floor(WORLD_HEIGHT * 0.45)
): void {
  const x0 = Math.round(cx - asset.width * 0.5);
  const y0 = Math.round(cy - asset.height * 0.5);
  for (let py = 0; py < asset.height; py++) {
    for (let px = 0; px < asset.width; px++) {
      const m = asset.matId[py * asset.width + px];
      if (m !== 0) {
        sim.grid.setCell(x0 + px, y0 + py, m);
      }
    }
  }
}
