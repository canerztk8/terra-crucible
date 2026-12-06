import { ElementRegistry } from '../elements/registry';
import { WORLD_HEIGHT, WORLD_WIDTH, WorldGrid } from './WorldGrid';

import type { PressureField } from './PressureField';

export interface Vec2 {
  x: number;
  y: number;
}

export interface PixelRigidBody {
  id: number;
  name: string;
  width: number;
  height: number;
  matId: Uint16Array;
  colorVar: Uint8Array;
  temp: Float32Array;
  charge: Uint8Array;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  angularVel: number;
  comX: number; // local center of mass (relative to pixel space)
  comY: number;
  mass: number;
  avgDensity: number;
  inertia: number;
  boundingRadius: number;
  pixelCount: number;
  contour: Vec2[]; // simplified hull points relative to (comX, comY)
  stampedIndices: number[];
  sleeping: boolean;
}

// --- Marching Squares + Segment Chaining + Douglas-Peucker Simplification ---

function perpDist(pt: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot(pt.x - a.x, pt.y - a.y);
  const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq));
  return Math.hypot(pt.x - (a.x + t * dx), pt.y - (a.y + t * dy));
}

export function douglasPeucker(points: Vec2[], epsilon: number): Vec2[] {
  if (points.length <= 3) return points.slice();
  let maxDist = 0;
  let maxIdx = 0;
  const end = points.length - 1;
  for (let i = 1; i < end; i++) {
    const d = perpDist(points[i], points[0], points[end]);
    if (d > maxDist) {
      maxDist = d;
      maxIdx = i;
    }
  }
  if (maxDist > epsilon) {
    const left = douglasPeucker(points.slice(0, maxIdx + 1), epsilon);
    const right = douglasPeucker(points.slice(maxIdx), epsilon);
    return left.slice(0, left.length - 1).concat(right);
  }
  return [points[0], points[end]];
}

// Standard Marching Squares lookup table on 2x2 cell corners (tl, tr, br, bl)
// Edge mids: 0=top (0.5, 0), 1=right (1, 0.5), 2=bottom (0.5, 1), 3=left (0, 0.5)
const MS_EDGES: Array<Array<[number, number]>> = [
  [],
  [[3, 2]],
  [[2, 1]],
  [[3, 1]],
  [[1, 0]],
  [[3, 0], [1, 2]],
  [[2, 0]],
  [[3, 0]],
  [[0, 3]],
  [[0, 2]],
  [[0, 1], [2, 3]],
  [[0, 1]],
  [[1, 3]],
  [[1, 2]],
  [[2, 3]],
  [],
];

function edgePoint(gx: number, gy: number, edge: number): Vec2 {
  switch (edge) {
    case 0: return { x: gx + 0.5, y: gy };
    case 1: return { x: gx + 1.0, y: gy + 0.5 };
    case 2: return { x: gx + 0.5, y: gy + 1.0 };
    default: return { x: gx, y: gy + 0.5 };
  }
}

export function extractMarchingSquaresContour(
  matId: Uint16Array,
  width: number,
  height: number,
  comX: number,
  comY: number,
  epsilon = 1.25
): Vec2[] {
  const segments: Array<[Vec2, Vec2]> = [];
  const sample = (x: number, y: number): number => {
    if (x < 0 || x >= width || y < 0 || y >= height) return 0;
    return matId[y * width + x] !== 0 ? 1 : 0;
  };

  for (let y = -1; y < height; y++) {
    for (let x = -1; x < width; x++) {
      const tl = sample(x, y);
      const tr = sample(x + 1, y);
      const br = sample(x + 1, y + 1);
      const bl = sample(x, y + 1);
      const mask = (tl << 3) | (tr << 2) | (br << 1) | bl;
      const pairs = MS_EDGES[mask];
      if (pairs.length === 0) continue;
      for (const [e0, e1] of pairs) {
        segments.push([edgePoint(x, y, e0), edgePoint(x, y, e1)]);
      }
    }
  }

  if (segments.length === 0) {
    return [
      { x: -width * 0.5, y: -height * 0.5 },
      { x: width * 0.5, y: -height * 0.5 },
      { x: width * 0.5, y: height * 0.5 },
      { x: -width * 0.5, y: height * 0.5 },
    ];
  }

  // Chain directed segments into largest closed loop
  const used = new Uint8Array(segments.length);
  const keyOf = (p: Vec2) => `${Math.round(p.x * 2)},${Math.round(p.y * 2)}`;
  const startBuckets = new Map<string, number[]>();
  for (let i = 0; i < segments.length; i++) {
    const k = keyOf(segments[i][0]);
    const list = startBuckets.get(k);
    if (list) list.push(i);
    else startBuckets.set(k, [i]);
  }

  let bestLoop: Vec2[] = [];
  for (let i = 0; i < segments.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    const loop: Vec2[] = [segments[i][0], segments[i][1]];
    let cur = segments[i][1];
    let guard = 0;
    while (guard++ < segments.length) {
      const candidates = startBuckets.get(keyOf(cur));
      if (!candidates) break;
      let nextIdx = -1;
      for (const ci of candidates) {
        if (!used[ci]) {
          nextIdx = ci;
          break;
        }
      }
      if (nextIdx === -1) break;
      used[nextIdx] = 1;
      cur = segments[nextIdx][1];
      loop.push(cur);
      if (Math.hypot(cur.x - loop[0].x, cur.y - loop[0].y) < 0.25) break;
    }
    if (loop.length > bestLoop.length) {
      bestLoop = loop;
    }
  }

  const simplified = douglasPeucker(bestLoop, epsilon);
  // Shift relative to center of mass and subsample if still dense
  const maxPts = 36;
  const stride = Math.max(1, Math.floor(simplified.length / maxPts));
  const out: Vec2[] = [];
  for (let i = 0; i < simplified.length; i += stride) {
    out.push({
      x: simplified[i].x - comX,
      y: simplified[i].y - comY,
    });
  }
  return out;
}

export interface WheelJointConstraint {
  chassisId: number;
  wheelId: number;
  anchorX: number;
  anchorY: number;
  motorTorque: number;
  enabled: boolean;
}

export class RigidBodyBridge {
  public readonly bodies: PixelRigidBody[] = [];
  public readonly wheelJoints: WheelJointConstraint[] = [];
  private nextId = 1;

  public clear(grid: WorldGrid): void {
    this.unstampAll(grid);
    this.bodies.length = 0;
    this.wheelJoints.length = 0;
    this.nextId = 1;
  }

  public addBody(
    name: string,
    width: number,
    height: number,
    matId: Uint16Array,
    x: number,
    y: number,
    registry: ElementRegistry,
    colorVar?: Uint8Array
  ): PixelRigidBody {
    const id = this.nextId <= 250 ? this.nextId++ : ((this.nextId++ % 250) + 1);
    const len = width * height;
    const cv = colorVar ? new Uint8Array(colorVar) : new Uint8Array(len);
    const temp = new Float32Array(len);
    const charge = new Uint8Array(len);

    for (let i = 0; i < len; i++) {
      const m = matId[i];
      temp[i] = m !== 0 ? registry.defaultTemp[m] : 20;
      if (!colorVar) cv[i] = (i * 73 + 37) & 255;
    }

    const body: PixelRigidBody = {
      id,
      name,
      width,
      height,
      matId: new Uint16Array(matId),
      colorVar: cv,
      temp,
      charge,
      x,
      y,
      vx: 0,
      vy: 0,
      angle: 0,
      angularVel: 0,
      comX: width * 0.5,
      comY: height * 0.5,
      mass: 100,
      avgDensity: 1000,
      inertia: 1000,
      boundingRadius: Math.hypot(width, height) * 0.5,
      pixelCount: 0,
      contour: [],
      stampedIndices: [],
      sleeping: false,
    };

    this.recomputeMassAndContour(body, registry);
    this.bodies.push(body);
    return body;
  }

  public recomputeMassAndContour(body: PixelRigidBody, registry: ElementRegistry): void {
    let totalMass = 0;
    let sumX = 0;
    let sumY = 0;
    let count = 0;
    let densitySum = 0;

    for (let py = 0; py < body.height; py++) {
      for (let px = 0; px < body.width; px++) {
        const m = body.matId[py * body.width + px];
        if (m === 0) continue;
        const d = Math.max(150, registry.density[m]);
        totalMass += d * 0.001;
        densitySum += d;
        sumX += px * d * 0.001;
        sumY += py * d * 0.001;
        count++;
      }
    }

    body.pixelCount = count;
    if (count === 0 || totalMass <= 0) {
      body.mass = 1;
      body.avgDensity = 800;
      body.inertia = 10;
      body.contour = [];
      return;
    }

    body.comX = sumX / totalMass;
    body.comY = sumY / totalMass;
    body.mass = totalMass;
    body.avgDensity = densitySum / count;

    let inertia = 0;
    let maxR = 2;
    for (let py = 0; py < body.height; py++) {
      for (let px = 0; px < body.width; px++) {
        const m = body.matId[py * body.width + px];
        if (m === 0) continue;
        const dx = px - body.comX;
        const dy = py - body.comY;
        const rSq = dx * dx + dy * dy;
        inertia += Math.max(150, registry.density[m]) * 0.001 * rSq;
        if (rSq > maxR * maxR) maxR = Math.sqrt(rSq);
      }
    }
    body.inertia = Math.max(totalMass * 4, inertia);
    body.boundingRadius = maxR + 1.5;
    body.contour = extractMarchingSquaresContour(
      body.matId,
      body.width,
      body.height,
      body.comX,
      body.comY,
      1.2
    );
  }

  public unstampAll(grid: WorldGrid): void {
    for (const body of this.bodies) {
      for (const idx of body.stampedIndices) {
        if (grid.rigidMask[idx] === body.id) {
          grid.rigidMask[idx] = 0;
          grid.matId[idx] = 0;
          grid.charge[idx] = 0;
          const x = idx % WORLD_WIDTH;
          const y = (idx / WORLD_WIDTH) | 0;
          grid.markDirty(x, y);
        }
      }
      body.stampedIndices.length = 0;
    }
  }

  public spawnMotorVehicle(grid: WorldGrid, cx: number, cy: number, motorTorque = 0.08): PixelRigidBody[] {
    const reg = grid.registry;
    const steelId = reg.getId('steel');
    const copperId = reg.getId('copper');
    const rubberId = reg.getId('rubber');
    const batteryId = reg.getId('battery');
    const cyanLedId = reg.getId('cyan_led');

    // Chassis (24x8)
    const cw = 24;
    const ch = 8;
    const cMat = new Uint16Array(cw * ch);
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        if (y === 0 && (x < 3 || x > cw - 4)) continue;
        let m = steelId;
        if (y >= 2 && y <= 4 && x >= 9 && x <= 14) m = batteryId;
        else if (y === 2 && x >= cw - 3) m = cyanLedId;
        else if (y >= 5 && (x === 5 || x === cw - 6)) m = copperId;
        cMat[y * cw + x] = m;
      }
    }
    const chassis = this.addBody('Motorized Rover Chassis', cw, ch, cMat, cx, cy, reg);

    // Wheel builder (9x9 rubber tire + steel rim + copper hub)
    const makeWheel = (name: string, wx: number, wy: number): PixelRigidBody => {
      const ws = 9;
      const wMat = new Uint16Array(ws * ws);
      for (let y = 0; y < ws; y++) {
        for (let x = 0; x < ws; x++) {
          const d = Math.hypot(x - 4, y - 4);
          if (d <= 4.2) {
            wMat[y * ws + x] = d >= 2.6 ? rubberId : d >= 1.2 ? steelId : copperId;
          }
        }
      }
      return this.addBody(name, ws, ws, wMat, wx, wy, reg);
    };

    const rearWheel = makeWheel('Rover Rear Wheel', cx - 8, cy + 6);
    const frontWheel = makeWheel('Rover Front Wheel', cx + 8, cy + 6);

    this.wheelJoints.push(
      { chassisId: chassis.id, wheelId: rearWheel.id, anchorX: -8, anchorY: 5.5, motorTorque, enabled: true },
      { chassisId: chassis.id, wheelId: frontWheel.id, anchorX: 8, anchorY: 5.5, motorTorque, enabled: true }
    );
    return [chassis, rearWheel, frontWheel];
  }

  public step(
    grid: WorldGrid,
    onPixelExplosion?: (x: number, y: number, power: number, heat: number) => void,
    pressureField?: PressureField
  ): void {
    if (this.bodies.length === 0) return;

    this.unstampAll(grid);

    const { registry } = grid;
    const toRemove: number[] = [];

    for (let bIdx = 0; bIdx < this.bodies.length; bIdx++) {
      const b = this.bodies[bIdx];
      if (b.pixelCount < 4) {
        toRemove.push(bIdx);
        continue;
      }

      // 1. Sample buoyancy, water drag & ferro-magnetism around body pixels
      let submergedWater = 0;
      let waterDensitySum = 0;
      let ferroCount = 0;
      const cosA = Math.cos(b.angle);
      const sinA = Math.sin(b.angle);

      const sampleStep = Math.max(1, Math.floor((b.width * b.height) / 140));
      let sampledSolid = 0;
      for (let i = 0; i < b.width * b.height; i += sampleStep) {
        const lm = b.matId[i];
        if (lm === 0) continue;
        sampledSolid++;
        if (registry.isFerromagnetic[lm]) ferroCount++;
        const lx = (i % b.width) - b.comX;
        const ly = ((i / b.width) | 0) - b.comY;
        const wx = Math.round(b.x + lx * cosA - ly * sinA);
        const wy = Math.round(b.y + lx * sinA + ly * cosA);
        if (wx >= 0 && wx < WORLD_WIDTH && wy >= 0 && wy < WORLD_HEIGHT) {
          const wm = grid.matId[wy * WORLD_WIDTH + wx];
          if (wm !== 0 && registry.stateCode[wm] === 2) {
            submergedWater++;
            waterDensitySum += registry.density[wm];
          }
        }
      }

      const subFrac = sampledSolid > 0 ? submergedWater / sampledSolid : 0;
      const avgFluidDensity = submergedWater > 0 ? waterDensitySum / submergedWater : 0;

      // Gravity + Archimedes buoyancy (#27)
      let ay = 0.22;
      if (subFrac > 0) {
        const buoyRatio = (avgFluidDensity / Math.max(100, b.avgDensity)) * subFrac;
        ay -= 0.22 * buoyRatio * 1.35;
        b.vx *= 1 - 0.08 * subFrac;
        b.vy *= 1 - 0.1 * subFrac;
        b.angularVel *= 1 - 0.14 * subFrac;
      }

      // Wind & Acoustic Shockwave force (#5, #22)
      if (pressureField) {
        const [pwx, pwy] = pressureField.sampleWindAt(b.x, b.y);
        const sh = pressureField.sampleShockAt(b.x, b.y);
        b.vx += pwx * 0.04;
        b.vy += pwy * 0.04;
        if (sh > 2.5) {
          b.vx += (pwx >= 0 ? 1 : -1) * Math.min(1.6, sh * 0.08);
          b.vy -= Math.min(1.2, sh * 0.05);
        }
      }

      // Magnetic Attraction for Ferromagnetic Rigid Bodies (#33)
      if (ferroCount > 0 && ((grid.tickCount + b.id) & 1) === 0) {
        const minMx = Math.max(2, Math.round(b.x - 24));
        const maxMx = Math.min(WORLD_WIDTH - 3, Math.round(b.x + 24));
        const minMy = Math.max(2, Math.round(b.y - 24));
        const maxMy = Math.min(WORLD_HEIGHT - 3, Math.round(b.y + 24));
        for (let my = minMy; my <= maxMy; my += 3) {
          for (let mx = minMx; mx <= maxMx; mx += 3) {
            const mi = my * WORLD_WIDTH + mx;
            const mm = grid.matId[mi];
            const mc = registry.machineryCode[mm];
            if (mc === 6 || (mc === 7 && grid.charge[mi] >= 90)) {
              const dx = mx - b.x;
              const dy = my - b.y;
              const dist = Math.hypot(dx, dy);
              if (dist > 2 && dist < 26) {
                const f = (mc === 7 ? 0.34 : 0.22) / (dist * 0.16 + 1);
                b.vx += (dx / dist) * f;
                b.vy += (dy / dist) * f;
              }
            }
          }
        }
      }

      b.vy += ay;
      b.vx *= 0.992;
      b.vy *= 0.995;
      b.angularVel *= 0.95;

      // Clamp velocities to prevent tunneling
      b.vx = Math.max(-5.5, Math.min(5.5, b.vx));
      b.vy = Math.max(-5.5, Math.min(5.5, b.vy));
      b.angularVel = Math.max(-0.22, Math.min(0.22, b.angularVel));

      // Sub-step integration + contour collision against WorldGrid terrain
      const subSteps = 2;
      const dt = 1 / subSteps;
      for (let s = 0; s < subSteps; s++) {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.angle += b.angularVel * dt;

        // World bounds clamp
        const pad = 6;
        if (b.x < pad) {
          b.x = pad;
          b.vx = Math.abs(b.vx) * 0.4;
        } else if (b.x > WORLD_WIDTH - pad) {
          b.x = WORLD_WIDTH - pad;
          b.vx = -Math.abs(b.vx) * 0.4;
        }
        if (b.y < pad) {
          b.y = pad;
          b.vy = Math.abs(b.vy) * 0.4;
        } else if (b.y > WORLD_HEIGHT - pad) {
          b.y = WORLD_HEIGHT - pad;
          b.vy = 0;
          b.vx *= 0.85;
          b.angularVel *= 0.8;
        }

        this.resolveTerrainCollisions(b, grid);
      }
    }

    // 1b. Motorized Suspension Wheel Joint Constraints (#34)
    const connectedPairs = new Set<number>();
    for (const j of this.wheelJoints) {
      const chassis = this.bodies.find((x) => x.id === j.chassisId);
      const wheel = this.bodies.find((x) => x.id === j.wheelId);
      if (!chassis || !wheel) continue;
      connectedPairs.add((Math.min(chassis.id, wheel.id) << 10) | Math.max(chassis.id, wheel.id));

      const cosA = Math.cos(chassis.angle);
      const sinA = Math.sin(chassis.angle);
      const targetX = chassis.x + j.anchorX * cosA - j.anchorY * sinA;
      const targetY = chassis.y + j.anchorX * sinA + j.anchorY * cosA;
      const ex = targetX - wheel.x;
      const ey = targetY - wheel.y;

      wheel.vx += ex * 0.38;
      wheel.vy += ey * 0.38;
      chassis.vx -= ex * 0.14;
      chassis.vy -= ey * 0.14;

      if (j.enabled) {
        wheel.angularVel = Math.max(-0.22, Math.min(0.22, wheel.angularVel + j.motorTorque));
        // Wheel ground drive traction pushes forward along chassis orientation
        const belowY = Math.min(WORLD_HEIGHT - 1, Math.round(wheel.y + wheel.boundingRadius + 1));
        const gx = Math.max(0, Math.min(WORLD_WIDTH - 1, Math.round(wheel.x)));
        const supportMat = grid.matId[belowY * WORLD_WIDTH + gx];
        if (belowY >= WORLD_HEIGHT - 3 || (supportMat !== 0 && registry.stateCode[supportMat] <= 1)) {
          const drive = j.motorTorque * 3.2;
          wheel.vx += cosA * drive;
          chassis.vx += cosA * drive * 0.65;
        }
      }
    }

    // 2. Simple rigid-body vs rigid-body separation & impulse
    for (let i = 0; i < this.bodies.length; i++) {
      const a = this.bodies[i];
      for (let j = i + 1; j < this.bodies.length; j++) {
        const b = this.bodies[j];
        if (connectedPairs.has((Math.min(a.id, b.id) << 10) | Math.max(a.id, b.id))) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDist = (a.boundingRadius + b.boundingRadius) * 0.72;
        const distSq = dx * dx + dy * dy;
        if (distSq > 0.001 && distSq < minDist * minDist) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = (minDist - dist) * 0.5;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;
          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const vn = rvx * nx + rvy * ny;
          if (vn < 0) {
            const jImp = -1.2 * vn * 0.5;
            a.vx -= nx * jImp;
            a.vy -= ny * jImp;
            b.vx += nx * jImp;
            b.vy += ny * jImp;
          }
        }
      }
    }

    // 3. Inverse-rotation rasterization into WorldGrid + pixel hazard interaction
    for (let bIdx = 0; bIdx < this.bodies.length; bIdx++) {
      const b = this.bodies[bIdx];
      if (b.pixelCount < 4) continue;
      const modified = this.stampAndInteract(b, grid, onPixelExplosion);
      if (modified) {
        this.recomputeMassAndContour(b, registry);
        if (b.pixelCount < 4) toRemove.push(bIdx);
      }
    }

    // Remove shattered bodies
    for (let i = toRemove.length - 1; i >= 0; i--) {
      this.bodies.splice(toRemove[i], 1);
    }
  }

  private resolveTerrainCollisions(b: PixelRigidBody, grid: WorldGrid): void {
    const { registry, matId, rigidMask } = grid;
    const cosA = Math.cos(b.angle);
    const sinA = Math.sin(b.angle);

    let corrX = 0;
    let corrY = 0;
    let contacts = 0;
    let avgContactX = 0;
    let avgContactY = 0;
    let normX = 0;
    let normY = 0;

    const isSolidWorld = (wx: number, wy: number): boolean => {
      if (wx < 0 || wx >= WORLD_WIDTH || wy >= WORLD_HEIGHT) return true;
      if (wy < 0) return false;
      const idx = wy * WORLD_WIDTH + wx;
      if (rigidMask[idx] !== 0) return false;
      const m = matId[idx];
      return m !== 0 && registry.stateCode[m] <= 1; // solid or settled powder
    };

    for (const pt of b.contour) {
      const rx = pt.x * cosA - pt.y * sinA;
      const ry = pt.x * sinA + pt.y * cosA;
      const wx = Math.round(b.x + rx);
      const wy = Math.round(b.y + ry);

      if (!isSolidWorld(wx, wy)) continue;

      // Estimate surface normal from 3x3 neighborhood empty space
      let gx = 0;
      let gy = 0;
      for (let oy = -2; oy <= 2; oy++) {
        for (let ox = -2; ox <= 2; ox++) {
          if (!isSolidWorld(wx + ox, wy + oy)) {
            gx += ox;
            gy += oy;
          }
        }
      }
      const glen = Math.hypot(gx, gy);
      const nx = glen > 0.01 ? gx / glen : 0;
      const ny = glen > 0.01 ? gy / glen : -1;

      corrX += nx * 0.45;
      corrY += ny * 0.45;
      normX += nx;
      normY += ny;
      avgContactX += rx;
      avgContactY += ry;
      contacts++;
    }

    if (contacts > 0) {
      b.x += Math.max(-2.5, Math.min(2.5, corrX / Math.sqrt(contacts)));
      b.y += Math.max(-2.5, Math.min(2.5, corrY / Math.sqrt(contacts)));

      const nLen = Math.hypot(normX, normY) || 1;
      const nx = normX / nLen;
      const ny = normY / nLen;
      const rx = avgContactX / contacts;
      const ry = avgContactY / contacts;

      const vContactX = b.vx - b.angularVel * ry;
      const vContactY = b.vy + b.angularVel * rx;
      const vn = vContactX * nx + vContactY * ny;

      if (vn < 0) {
        const restitution = 0.2;
        const rCrossN = rx * ny - ry * nx;
        const denom = 1 / b.mass + (rCrossN * rCrossN) / b.inertia;
        const j = (-(1 + restitution) * vn) / denom;

        b.vx += (j * nx) / b.mass;
        b.vy += (j * ny) / b.mass;
        b.angularVel += (rCrossN * j) / b.inertia;

        // Tangential friction
        const tx = -ny;
        const ty = nx;
        const vt = vContactX * tx + vContactY * ty;
        const jt = Math.max(-j * 0.45, Math.min(j * 0.45, -vt / denom));
        b.vx += (jt * tx) / b.mass;
        b.vy += (jt * ty) / b.mass;
        b.angularVel += ((rx * ty - ry * tx) * jt) / b.inertia;
      }
    }
  }

  private stampAndInteract(
    b: PixelRigidBody,
    grid: WorldGrid,
    onPixelExplosion?: (x: number, y: number, power: number, heat: number) => void
  ): boolean {
    const { registry } = grid;
    const cosA = Math.cos(b.angle);
    const sinA = Math.sin(b.angle);

    // Compute world AABB using boundingRadius
    const r = Math.ceil(b.boundingRadius) + 1;
    const minX = Math.max(0, Math.floor(b.x - r));
    const maxX = Math.min(WORLD_WIDTH - 1, Math.ceil(b.x + r));
    const minY = Math.max(0, Math.floor(b.y - r));
    const maxY = Math.min(WORLD_HEIGHT - 1, Math.ceil(b.y + r));

    let modified = false;
    const fireId = registry.getId('fire');
    const smokeId = registry.getId('smoke');
    const ashId = registry.getId('ash');
    const brineId = registry.getId('brine');

    for (let wy = minY; wy <= maxY; wy++) {
      const dy = wy - b.y;
      for (let wx = minX; wx <= maxX; wx++) {
        const dx = wx - b.x;
        // Inverse rotation to local pixel space
        const lx = Math.round(dx * cosA + dy * sinA + b.comX);
        const ly = Math.round(-dx * sinA + dy * cosA + b.comY);
        if (lx < 0 || lx >= b.width || ly < 0 || ly >= b.height) continue;

        const lIdx = ly * b.width + lx;
        const localMat = b.matId[lIdx];
        if (localMat === 0) continue;

        const wIdx = wy * WORLD_WIDTH + wx;
        const existingWorldMat = grid.matId[wIdx];

        // Displace liquid/gas at this pixel gently if possible
        if (existingWorldMat !== 0 && grid.rigidMask[wIdx] === 0) {
          const st = registry.stateCode[existingWorldMat];
          if (st >= 2) {
            // Try pushing displaced liquid/gas up or sideways
            const pushOffsets = [-WORLD_WIDTH, -1, 1, -WORLD_WIDTH - 1, -WORLD_WIDTH + 1];
            for (const off of pushOffsets) {
              const tIdx = wIdx + off;
              if (tIdx >= 0 && tIdx < grid.size && grid.matId[tIdx] === 0 && grid.rigidMask[tIdx] === 0) {
                grid.matId[tIdx] = existingWorldMat;
                grid.temp[tIdx] = grid.temp[wIdx];
                grid.colorVar[tIdx] = grid.colorVar[wIdx];
                grid.life[tIdx] = grid.life[wIdx];
                grid.markDirty(tIdx % WORLD_WIDTH, (tIdx / WORLD_WIDTH) | 0);
                break;
              }
            }
          }
        }

        // Thermal coupling + pixel hazard check against 4 neighbors
        let envTemp = grid.temp[wIdx];
        let hitFire = false;
        let hitAcid = false;
        let hitCharge = false;

        const nCoords: Array<[number, number]> = [
          [wx - 1, wy],
          [wx + 1, wy],
          [wx, wy - 1],
          [wx, wy + 1],
        ];
        for (const [nx, ny] of nCoords) {
          if (nx < 0 || nx >= WORLD_WIDTH || ny < 0 || ny >= WORLD_HEIGHT) continue;
          const nIdx = ny * WORLD_WIDTH + nx;
          if (grid.rigidMask[nIdx] === b.id) continue;
          const nm = grid.matId[nIdx];
          envTemp = Math.max(envTemp, grid.temp[nIdx]);
          if (nm !== 0) {
            if (registry.isIgnitingSource[nm]) hitFire = true;
            if (registry.get(nm).tags.includes('acid')) hitAcid = true;
            if (grid.charge[nIdx] >= 128) hitCharge = true;
          }
        }

        // Diffuse heat into rigid pixel
        const cond = Math.max(0.05, registry.thermalCond[localMat]);
        b.temp[lIdx] += (envTemp - b.temp[lIdx]) * cond * 0.15;
        const pTemp = b.temp[lIdx];

        // Check explosive rigid pixel (e.g. Propane Cylinder!)
        const expPower = registry.explosivePower[localMat];
        if (expPower > 0 && pTemp >= registry.explosiveTemp[localMat]) {
          b.matId[lIdx] = 0;
          modified = true;
          onPixelExplosion?.(wx, wy, expPower, 1800);
          continue;
        }

        // Check combustion of rigid pixel
        const flamm = registry.flammability[localMat];
        if (flamm > 0 && (pTemp >= registry.autoIgnite[localMat] || (hitFire && grid.fastRand() < flamm * 0.08))) {
          b.temp[lIdx] = Math.max(b.temp[lIdx], registry.burnTemp[localMat]);
          if (grid.fastRand() < Math.max(0.02, registry.burnRate[localMat])) {
            b.matId[lIdx] = 0;
            modified = true;
            grid.setCell(wx, wy, grid.fastRand() < 0.7 ? fireId : smokeId, registry.burnTemp[localMat]);
            continue;
          }
        }

        // Check melting
        if (pTemp >= registry.meltPoint[localMat] && registry.meltInto[localMat] !== -1) {
          const meltedId = registry.meltInto[localMat];
          b.matId[lIdx] = 0;
          modified = true;
          grid.setCell(wx, wy, meltedId, pTemp);
          continue;
        }

        // Check acid corrosion
        if (hitAcid && registry.corrodible[localMat] > 0.2 && grid.fastRand() < registry.corrodible[localMat] * 0.05) {
          b.matId[lIdx] = 0;
          modified = true;
          grid.setCell(wx, wy, grid.fastRand() < 0.5 ? brineId : ashId, pTemp + 20);
          continue;
        }

        if (hitCharge && registry.elecCond[localMat] > 0.25) {
          b.charge[lIdx] = 240;
        } else if (b.charge[lIdx] > 0) {
          b.charge[lIdx] = Math.max(0, b.charge[lIdx] - 32);
        }

        // Stamp intact pixel into WorldGrid
        grid.matId[wIdx] = localMat;
        grid.temp[wIdx] = b.temp[lIdx];
        grid.colorVar[wIdx] = b.colorVar[lIdx];
        grid.charge[wIdx] = b.charge[lIdx];
        grid.rigidMask[wIdx] = b.id;
        b.stampedIndices.push(wIdx);
        grid.markDirty(wx, wy);
      }
    }

    return modified;
  }
}
