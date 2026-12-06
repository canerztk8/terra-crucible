import { RigArchetype, RigGaitParams } from '../engine/tools/RigMotionEngine';

export interface LockedMotionClip {
  id: string;
  archetype: RigArchetype;
  title: string;
  stripPath: string;
  frameCount: number;
  gait: RigGaitParams;
  keyMarks: Record<number, { hipY: number; footX: number; footY: number }>;
}

export const LOCKED_MOTION_CLIPS: LockedMotionClip[] = [
  {
    id: 'kaya_walk_locked',
    archetype: 'kaya',
    title: 'Dr. Kaya — Locked Field Walk Cycle',
    stripPath: '/references/locked/kaya_motion_walk_strip.png',
    frameCount: 6,
    gait: {
      strideLength: 7.5,
      stepHeight: 4.5,
      torsoBob: 1.5,
      leanAngle: 0.09,
      cycleSpeed: 0.3,
      verletDamping: 0.9,
      headlightPower: 1.15,
    },
    keyMarks: {
      0: { hipY: 28, footX: 26, footY: 41 },
      1: { hipY: 27, footX: 22, footY: 37 },
      2: { hipY: 27, footX: 16, footY: 37 },
      3: { hipY: 28, footX: 13, footY: 41 },
      4: { hipY: 27, footX: 17, footY: 40 },
      5: { hipY: 27, footX: 23, footY: 40 },
    },
  },
  {
    id: 'crawler_patrol_locked',
    archetype: 'crawler',
    title: 'Survey Crawler Mk.II — Tripod Gait',
    stripPath: '/references/locked/crawler_motion_patrol_strip.png',
    frameCount: 6,
    gait: {
      strideLength: 8.0,
      stepHeight: 3.6,
      torsoBob: 0.9,
      leanAngle: 0.04,
      cycleSpeed: 0.24,
      verletDamping: 0.92,
      headlightPower: 1.1,
    },
    keyMarks: {
      0: { hipY: 18, footX: 24, footY: 29 },
      1: { hipY: 17, footX: 22, footY: 26 },
      2: { hipY: 17, footX: 18, footY: 26 },
      3: { hipY: 18, footX: 15, footY: 29 },
      4: { hipY: 17, footX: 18, footY: 29 },
      5: { hipY: 17, footX: 22, footY: 29 },
    },
  },
];
