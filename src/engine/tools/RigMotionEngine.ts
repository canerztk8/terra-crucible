import { WORLD_HEIGHT, WORLD_WIDTH, WorldGrid } from '../sim/WorldGrid';

export type RigArchetype = 'kaya' | 'crawler';

export interface RigGaitParams {
  strideLength: number;   // px
  stepHeight: number;     // px
  torsoBob: number;       // px
  leanAngle: number;      // radians per unit vx
  cycleSpeed: number;     // rad/sec multiplier
  verletDamping: number;  // 0.8..0.99
  headlightPower: number; // 0..2
}

export const DEFAULT_KAYA_GAIT: RigGaitParams = {
  strideLength: 7.5,
  stepHeight: 4.2,
  torsoBob: 1.3,
  leanAngle: 0.08,
  cycleSpeed: 0.28,
  verletDamping: 0.9,
  headlightPower: 1.0,
};

export const DEFAULT_CRAWLER_GAIT: RigGaitParams = {
  strideLength: 8.0,
  stepHeight: 3.5,
  torsoBob: 0.8,
  leanAngle: 0.04,
  cycleSpeed: 0.22,
  verletDamping: 0.92,
  headlightPower: 1.0,
};

export interface RigControlState {
  left: boolean;
  right: boolean;
  jump: boolean;
  aimAngle: number;
}

export interface VerletNode {
  x: number;
  y: number;
  oldX: number;
  oldY: number;
}

export interface PixelRigEntity {
  id: number;
  maskId: number; // 240..254 reserved for rigs
  archetype: RigArchetype;
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  phase: number;
  health: number;
  temp: number;
  shorted: boolean;
  autonomous: boolean;
  patrolTimer: number;
  gait: RigGaitParams;
  scarf: VerletNode[];
  stampedIndices: number[];
  // Computed IK joint coordinates for visual studio overlay
  debugJoints: {
    hip: { x: number; y: number };
    head: { x: number; y: number };
    feet: Array<{ x: number; y: number; kneeX: number; kneeY: number }>;
  };
}

export function solveTwoBoneIK(
  hipX: number,
  hipY: number,
  targetX: number,
  targetY: number,
  len1: number,
  len2: number,
  bendDir: number
): { kneeX: number; kneeY: number; footX: number; footY: number } {
  let dx = targetX - hipX;
  let dy = targetY - hipY;
  let dist = Math.hypot(dx, dy);
  const maxReach = Math.max(0.5, len1 + len2 - 0.15);
  const minReach = Math.abs(len1 - len2) + 0.15;
  if (dist < 0.001) {
    dx = 0;
    dy = minReach;
    dist = minReach;
  }
  if (dist > maxReach) {
    dx = (dx / dist) * maxReach;
    dy = (dy / dist) * maxReach;
    dist = maxReach;
  } else if (dist < minReach) {
    dx = (dx / dist) * minReach;
    dy = (dy / dist) * minReach;
    dist = minReach;
  }

  const baseAngle = Math.atan2(dy, dx);
  const cosA = Math.max(-1, Math.min(1, (len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist)));
  const angleOffset = Math.acos(cosA) * bendDir;
  const kneeX = hipX + Math.cos(baseAngle + angleOffset) * len1;
  const kneeY = hipY + Math.sin(baseAngle + angleOffset) * len1;

  return {
    kneeX,
    kneeY,
    footX: hipX + dx,
    footY: hipY + dy,
  };
}

export class RigMotionEngine {
  public readonly entities: PixelRigEntity[] = [];
  public controls: RigControlState = { left: false, right: false, jump: false, aimAngle: 0 };
  private nextId = 1;

  public clear(grid: WorldGrid): void {
    this.unstampAll(grid);
    this.entities.length = 0;
  }

  public spawnEntity(
    archetype: RigArchetype,
    x: number,
    y: number,
    autonomous = true,
    gaitOverride?: Partial<RigGaitParams>
  ): PixelRigEntity {
    const id = this.nextId++;
    const maskId = 240 + ((id - 1) % 14);
    const baseGait = archetype === 'kaya' ? DEFAULT_KAYA_GAIT : DEFAULT_CRAWLER_GAIT;
    const scarf: VerletNode[] = [];
    for (let i = 0; i < 6; i++) {
      scarf.push({ x: x - i * 1.8, y: y - 10, oldX: x - i * 1.8, oldY: y - 10 });
    }
    const entity: PixelRigEntity = {
      id,
      maskId,
      archetype,
      name: archetype === 'kaya' ? 'Dr. Kaya (Field Engineer)' : 'Survey Crawler Mk.II',
      x,
      y,
      vx: 0,
      vy: 0,
      facing: 1,
      grounded: false,
      phase: 0,
      health: 100,
      temp: 20,
      shorted: false,
      autonomous,
      patrolTimer: 90,
      gait: { ...baseGait, ...(gaitOverride ?? {}) },
      scarf,
      stampedIndices: [],
      debugJoints: {
        hip: { x, y: y - 6 },
        head: { x, y: y - 18 },
        feet: [],
      },
    };
    this.entities.push(entity);
    return entity;
  }

  public unstampAll(grid: WorldGrid): void {
    for (const ent of this.entities) {
      for (const idx of ent.stampedIndices) {
        if (grid.rigidMask[idx] === ent.maskId) {
          grid.rigidMask[idx] = 0;
          grid.matId[idx] = 0;
          grid.charge[idx] = 0;
          grid.markDirty(idx % WORLD_WIDTH, (idx / WORLD_WIDTH) | 0);
        }
      }
      ent.stampedIndices.length = 0;
    }
  }

  private isTerrainSolid(grid: WorldGrid, x: number, y: number, selfMask: number): boolean {
    const xi = Math.round(x);
    const yi = Math.round(y);
    if (xi < 1 || xi >= WORLD_WIDTH - 1 || yi >= WORLD_HEIGHT - 1) return true;
    if (yi < 0) return false;
    const idx = yi * WORLD_WIDTH + xi;
    if (grid.rigidMask[idx] === selfMask) return false;
    const m = grid.matId[idx];
    return m !== 0 && grid.registry.stateCode[m] <= 1;
  }

  private findGroundY(grid: WorldGrid, x: number, startY: number, maxDrop: number, selfMask: number): number {
    const xi = Math.max(1, Math.min(WORLD_WIDTH - 2, Math.round(x)));
    const y0 = Math.max(0, Math.round(startY - 6));
    const y1 = Math.min(WORLD_HEIGHT - 2, Math.round(startY + maxDrop));
    for (let y = y0; y <= y1; y++) {
      const idx = y * WORLD_WIDTH + xi;
      if (grid.rigidMask[idx] === selfMask) continue;
      const m = grid.matId[idx];
      if (m !== 0 && grid.registry.stateCode[m] <= 1) {
        return y;
      }
    }
    return startY + 2;
  }

  public step(
    grid: WorldGrid,
    onExplosion?: (x: number, y: number, power: number, heat: number) => void
  ): void {
    if (this.entities.length === 0) return;

    this.unstampAll(grid);
    const toRemove: number[] = [];

    for (let i = 0; i < this.entities.length; i++) {
      const e = this.entities[i];
      if (e.health <= 0) {
        toRemove.push(i);
        continue;
      }

      // 1. Movement intent (either manual keyboard or autonomous patrol)
      let moveDir = 0;
      let wantJump = false;

      if (!e.autonomous) {
        if (this.controls.left) moveDir -= 1;
        if (this.controls.right) moveDir += 1;
        wantJump = this.controls.jump;
      } else if (!e.shorted) {
        e.patrolTimer--;
        if (e.patrolTimer <= 0) {
          e.facing = e.facing === 1 ? -1 : 1;
          e.patrolTimer = 110 + (grid.fastRandInt(120));
        }
        moveDir = e.facing;
        // Look ahead for step-up wall vs steep cliff
        const aheadSolid = this.isTerrainSolid(grid, e.x + moveDir * 9, e.y - 6, e.maskId);
        const headBlocked = this.isTerrainSolid(grid, e.x + moveDir * 9, e.y - 16, e.maskId);
        if (aheadSolid && !headBlocked && e.grounded) {
          wantJump = true;
        } else if (headBlocked || e.x < 18 || e.x > WORLD_WIDTH - 18) {
          e.facing = e.facing === 1 ? -1 : 1;
          moveDir = e.facing;
          e.patrolTimer = 90;
        }
      }

      if (moveDir !== 0) e.facing = moveDir > 0 ? 1 : -1;

      const targetSpeed = e.archetype === 'kaya' ? 1.45 : 0.95;
      e.vx += (moveDir * targetSpeed - e.vx) * 0.24;
      e.vy += 0.25; // gravity

      // Check water buoyancy / resistance
      const bodySampleIdx =
        Math.max(0, Math.min(WORLD_HEIGHT - 1, Math.round(e.y - 6))) * WORLD_WIDTH +
        Math.max(0, Math.min(WORLD_WIDTH - 1, Math.round(e.x)));
      const waterMat = grid.matId[bodySampleIdx];
      if (waterMat !== 0 && grid.registry.stateCode[waterMat] === 2) {
        e.vy -= 0.14;
        e.vx *= 0.85;
        e.vy *= 0.86;
        if (e.archetype === 'crawler' && grid.registry.isWater[waterMat] && !e.shorted) {
          e.shorted = true;
          e.health -= 25;
          grid.setCell(Math.round(e.x), Math.round(e.y - 6), grid.registry.getId('arc_spark'), 1400);
        }
      }

      if (wantJump && e.grounded) {
        e.vy = e.archetype === 'kaya' ? -3.4 : -2.6;
        e.grounded = false;
      }

      // Horizontal move + step-up up to 5 pixels on gentle sand/stone slopes
      const nextX = e.x + e.vx;
      const bodyBlocked = this.isTerrainSolid(grid, nextX, e.y - 6, e.maskId);
      if (!bodyBlocked) {
        e.x = nextX;
      } else if (!this.isTerrainSolid(grid, nextX, e.y - 11, e.maskId)) {
        e.x = nextX;
        e.y -= 3;
      } else {
        e.vx = 0;
      }
      e.x = Math.max(10, Math.min(WORLD_WIDTH - 10, e.x));

      // Vertical move + foot ground snap
      e.y += e.vy;
      e.grounded = false;
      if (e.vy >= 0) {
        const feetSpan = e.archetype === 'kaya' ? 3 : 6;
        const gY = Math.min(
          this.findGroundY(grid, e.x - feetSpan, e.y - 2, 5, e.maskId),
          this.findGroundY(grid, e.x + feetSpan, e.y - 2, 5, e.maskId)
        );
        if (gY <= e.y + 1.5 && e.y - gY >= -5) {
          e.y = gY;
          e.vy = 0;
          e.grounded = true;
        }
      } else if (this.isTerrainSolid(grid, e.x, e.y - 20, e.maskId)) {
        e.vy = 0.2;
      }
      e.y = Math.max(20, Math.min(WORLD_HEIGHT - 2, e.y));

      // 2. Advance gait phase + solve Verlet secondary chain
      e.phase += Math.abs(e.vx) * e.gait.cycleSpeed + (e.grounded ? 0.03 : 0.01);

      const anchorX = e.x - e.facing * 1.5;
      const anchorY = e.y - 13;
      e.scarf[0].x = anchorX;
      e.scarf[0].y = anchorY;
      for (let s = 1; s < e.scarf.length; s++) {
        const n = e.scarf[s];
        const vx = (n.x - n.oldX) * e.gait.verletDamping;
        const vy = (n.y - n.oldY) * e.gait.verletDamping;
        n.oldX = n.x;
        n.oldY = n.y;
        n.x += vx - e.facing * 0.08;
        n.y += vy + 0.14;
      }
      for (let iter = 0; iter < 3; iter++) {
        for (let s = 1; s < e.scarf.length; s++) {
          const a = e.scarf[s - 1];
          const b = e.scarf[s];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d = Math.hypot(dx, dy) || 0.01;
          const targetLen = 1.65;
          const diff = (d - targetLen) / d;
          b.x -= dx * diff;
          b.y -= dy * diff;
        }
      }

      // 3. Rasterize articulated pixel-element anatomy & sense hazards
      if (e.archetype === 'kaya') {
        this.rasterizeKaya(e, grid);
      } else {
        this.rasterizeCrawler(e, grid);
      }

      // 4. Thermal / acid damage check on entity
      if (e.temp > 260) {
        e.health -= (e.temp - 260) * 0.015;
        if (e.archetype === 'crawler' && e.temp > 340) {
          e.health = 0;
          onExplosion?.(e.x, e.y - 6, 4.5, 1600);
        }
      }
      if (e.health <= 0) {
        toRemove.push(i);
      }
    }

    for (let i = toRemove.length - 1; i >= 0; i--) {
      this.entities.splice(toRemove[i], 1);
    }
  }

  private stampPixel(
    e: PixelRigEntity,
    grid: WorldGrid,
    wx: number,
    wy: number,
    matId: number,
    charge = 0
  ): void {
    const x = Math.round(wx);
    const y = Math.round(wy);
    if (x < 0 || x >= WORLD_WIDTH || y < 0 || y >= WORLD_HEIGHT) return;
    const idx = y * WORLD_WIDTH + x;
    const existing = grid.matId[idx];
    if (existing !== 0 && grid.rigidMask[idx] === 0) {
      // Sample heat / acid hazard
      e.temp += (grid.temp[idx] - e.temp) * 0.04;
      if (grid.registry.get(existing).tags.includes('acid')) {
        e.health -= 0.4;
      }
    } else {
      e.temp += (20 - e.temp) * 0.002;
    }
    grid.matId[idx] = matId;
    grid.temp[idx] = Math.max(e.temp, grid.temp[idx]);
    grid.charge[idx] = charge;
    grid.rigidMask[idx] = e.maskId;
    e.stampedIndices.push(idx);
    grid.markDirty(x, y);
  }

  private drawPixelSegment(
    e: PixelRigEntity,
    grid: WorldGrid,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    matId: number,
    thickness = 1
  ): void {
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.4));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const px = x0 + (x1 - x0) * t;
      const py = y0 + (y1 - y0) * t;
      this.stampPixel(e, grid, px, py, matId);
      if (thickness > 1) {
        this.stampPixel(e, grid, px + 1, py, matId);
      }
    }
  }

  private rasterizeKaya(e: PixelRigEntity, grid: WorldGrid): void {
    const reg = grid.registry;
    const clothId = reg.getId('cloth');
    const steelId = reg.getId('steel');
    const rubberId = reg.getId('rubber');
    const brassId = reg.getId('brass');
    const glassId = reg.getId('glass');
    const filamentId = reg.getId('tungsten_filament');
    const copperId = reg.getId('copper');

    const bob = e.grounded ? Math.abs(Math.sin(e.phase)) * e.gait.torsoBob * Math.min(1, Math.abs(e.vx)) : 0;
    const lean = e.vx * e.gait.leanAngle;

    const hipX = e.x;
    const hipY = e.y - 8 - bob;
    const shoulderX = hipX + Math.sin(lean) * 6;
    const shoulderY = hipY - 6;
    const headX = shoulderX + Math.sin(lean) * 2;
    const headY = shoulderY - 4;

    e.debugJoints.hip = { x: hipX, y: hipY };
    e.debugJoints.head = { x: headX, y: headY };
    e.debugJoints.feet = [];

    // 2-bone IK legs
    const speedBlend = Math.min(1, Math.abs(e.vx) / 1.1);
    for (let leg = 0; leg < 2; leg++) {
      const legPhase = e.phase + leg * Math.PI;
      const strideX = Math.cos(legPhase) * e.gait.strideLength * 0.5 * speedBlend;
      const liftY = Math.max(0, -Math.sin(legPhase)) * e.gait.stepHeight * speedBlend;
      const idealFootX = e.x + (leg === 0 ? -1.5 : 1.5) + strideX;
      const groundY = e.grounded ? this.findGroundY(grid, idealFootX, e.y - 2, 5, e.maskId) : e.y;
      const targetFootY = groundY - liftY;
      const ik = solveTwoBoneIK(hipX, hipY, idealFootX, targetFootY, 4.5, 4.5, e.facing);

      e.debugJoints.feet.push({
        x: ik.footX,
        y: ik.footY,
        kneeX: ik.kneeX,
        kneeY: ik.kneeY,
      });

      this.drawPixelSegment(e, grid, hipX, hipY, ik.kneeX, ik.kneeY, steelId, 1);
      this.drawPixelSegment(e, grid, ik.kneeX, ik.kneeY, ik.footX, ik.footY, rubberId, 1);
      // Boot toe
      this.stampPixel(e, grid, ik.footX + e.facing, ik.footY, rubberId);
    }

    // Torso (Ochre insulated jacket) + Belt copper lantern
    for (let dy = -6; dy <= 0; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        this.stampPixel(e, grid, hipX + dx + Math.sin(lean) * (-dy * 0.5), hipY + dy, clothId);
      }
    }
    this.stampPixel(e, grid, hipX + e.facing * 2, hipY, brassId);
    this.stampPixel(e, grid, hipX - e.facing * 2, hipY - 1, copperId);

    // Verlet scarf
    for (let s = 1; s < e.scarf.length; s++) {
      this.stampPixel(e, grid, e.scarf[s].x, e.scarf[s].y, clothId);
    }

    // Head + Titanium Helmet + Energized Headlamp (real GI light emitter!)
    for (let dy = -2; dy <= 1; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const mat = dy <= -1 ? steelId : glassId;
        this.stampPixel(e, grid, headX + dx, headY + dy, mat);
      }
    }
    const lampCharge = Math.round(Math.min(255, Math.max(0, e.gait.headlightPower * 250)));
    this.stampPixel(e, grid, headX + e.facing * 3, headY - 1, filamentId, lampCharge);
    this.stampPixel(e, grid, headX + e.facing * 3, headY, glassId, lampCharge);

    // Brass sampling arm
    const armAim = e.autonomous ? 0.15 * e.facing : this.controls.aimAngle;
    const handX = shoulderX + Math.cos(armAim) * 5 * (e.autonomous ? 1 : 1) + (e.autonomous ? e.facing * 4 : 0);
    const handY = shoulderY + Math.sin(armAim) * 3 + 1;
    this.drawPixelSegment(e, grid, shoulderX, shoulderY + 1, handX, handY, clothId);
    this.drawPixelSegment(e, grid, handX, handY, handX + e.facing * 3, handY, brassId);
  }

  private rasterizeCrawler(e: PixelRigEntity, grid: WorldGrid): void {
    const reg = grid.registry;
    const steelId = reg.getId('steel');
    const copperId = reg.getId('copper');
    const rubberId = reg.getId('rubber');
    const glassId = reg.getId('glass');
    const ledId = reg.getId('amber_led');
    const batteryId = reg.getId('battery');

    const bob = e.grounded ? Math.abs(Math.sin(e.phase)) * e.gait.torsoBob * Math.min(1, Math.abs(e.vx)) : 0;
    const bodyX = e.x;
    const bodyY = e.y - 8 - bob;

    e.debugJoints.hip = { x: bodyX, y: bodyY };
    e.debugJoints.head = { x: bodyX + e.facing * 6, y: bodyY - 2 };
    e.debugJoints.feet = [];

    // 4-leg articulated IK suspension
    const legOffsets = [-6, -2.5, 2.5, 6];
    const speedBlend = Math.min(1, Math.abs(e.vx) / 0.8);
    for (let l = 0; l < 4; l++) {
      const hipX = bodyX + legOffsets[l];
      const hipY = bodyY + 1;
      const legPhase = e.phase + (l % 2 === 0 ? 0 : Math.PI) + l * 0.4;
      const stride = Math.cos(legPhase) * e.gait.strideLength * 0.45 * speedBlend;
      const lift = Math.max(0, -Math.sin(legPhase)) * e.gait.stepHeight * speedBlend;
      const footX = hipX + (l < 2 ? -2 : 2) + stride;
      const gY = e.grounded ? this.findGroundY(grid, footX, e.y - 2, 5, e.maskId) : e.y;
      const ik = solveTwoBoneIK(hipX, hipY, footX, gY - lift, 4.2, 4.2, l < 2 ? -1 : 1);

      e.debugJoints.feet.push({ x: ik.footX, y: ik.footY, kneeX: ik.kneeX, kneeY: ik.kneeY });
      this.drawPixelSegment(e, grid, hipX, hipY, ik.kneeX, ik.kneeY, copperId);
      this.drawPixelSegment(e, grid, ik.kneeX, ik.kneeY, ik.footX, ik.footY, steelId);
      this.stampPixel(e, grid, ik.footX, ik.footY, rubberId);
    }

    // Steel chassis + Copper coil + Battery core
    for (let dy = -4; dy <= 1; dy++) {
      for (let dx = -6; dx <= 6; dx++) {
        if (dy === -4 && Math.abs(dx) > 4) continue;
        let mat = steelId;
        if (Math.abs(dx) <= 2 && dy >= -2 && dy <= -1) mat = batteryId;
        else if (Math.abs(dx) === 3 && dy === -2) mat = copperId;
        this.stampPixel(e, grid, bodyX + dx, bodyY + dy, mat);
      }
    }

    // Glass optical eye + glowing Amber LED (turns off if shorted!)
    const ledCharge = e.shorted ? 0 : Math.round(Math.min(255, e.gait.headlightPower * 250));
    this.stampPixel(e, grid, bodyX + e.facing * 7, bodyY - 2, glassId);
    this.stampPixel(e, grid, bodyX + e.facing * 7, bodyY - 1, ledId, ledCharge);
  }
}
