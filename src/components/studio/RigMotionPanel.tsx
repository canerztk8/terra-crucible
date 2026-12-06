import React, { useEffect, useRef, useState } from 'react';
import { Bot, User, Zap, Upload, Download, Play } from 'lucide-react';
import { SimulationEngine } from '../../engine/sim/SimulationEngine';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../../engine/sim/WorldGrid';
import {
  DEFAULT_CRAWLER_GAIT,
  DEFAULT_DRONE_GAIT,
  DEFAULT_KAYA_GAIT,
  RigArchetype,
  RigGaitParams,
} from '../../engine/tools/RigMotionEngine';
import { LOCKED_MOTION_CLIPS, LockedMotionClip } from '../../data/lockedMotionClips';
import { resolveRefSrc } from '../../data/embeddedRefs';

interface RigMotionPanelProps {
  sim: SimulationEngine;
  onClose: () => void;
}

interface MarkedPose {
  hipY: number;
  footX: number;
  footY: number;
}

export const RigMotionPanel: React.FC<RigMotionPanelProps> = ({ sim, onClose }) => {
  const [archetype, setArchetype] = useState<RigArchetype>('kaya');
  const [autonomous, setAutonomous] = useState<boolean>(true);
  const [gait, setGait] = useState<RigGaitParams>({ ...DEFAULT_KAYA_GAIT });

  // Frame / Video-Strip Motion Curve Extractor state
  const [frames, setFrames] = useState<ImageData[]>([]);
  const [frameIdx, setFrameIdx] = useState(0);
  const [marks, setMarks] = useState<Record<number, MarkedPose>>({});
  const [markMode, setMarkMode] = useState<'hip' | 'foot'>('foot');
  const [extractorMsg, setExtractorMsg] = useState(
    'Upload a video or multi-frame walk-cycle strip, or load the built-in 6-frame gait strip.'
  );

  const frameCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const applyGaitToActive = (next: RigGaitParams) => {
    setGait(next);
    for (const ent of sim.rigs.entities) {
      if (ent.archetype === archetype) {
        ent.gait = { ...next };
        ent.autonomous = autonomous;
      }
    }
  };

  // Load built-in synthetic 6-frame procedural reference strip so extractor works out-of-the-box
  const loadDemoWalkStrip = () => {
    const out: ImageData[] = [];
    const w = 64;
    const h = 64;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;

    const autoMarks: Record<number, MarkedPose> = {};
    for (let f = 0; f < 6; f++) {
      const ph = (f / 6) * Math.PI * 2;
      const bob = Math.abs(Math.sin(ph)) * 3.0;
      const hipY = 34 - bob;
      const footX = 32 + Math.cos(ph) * 9;
      const footY = 54 - Math.max(0, -Math.sin(ph)) * 6;
      autoMarks[f] = { hipY, footX, footY };

      ctx.fillStyle = '#252930';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#d99b38';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(32, hipY);
      ctx.lineTo(32 + Math.cos(ph) * 4, hipY + 10);
      ctx.lineTo(footX, footY);
      ctx.stroke();

      ctx.fillStyle = '#e6e9ed';
      ctx.fillRect(28, hipY - 16, 8, 16);
      ctx.fillStyle = '#ffe594';
      ctx.fillRect(34, hipY - 21, 5, 4);
      out.push(ctx.getImageData(0, 0, w, h));
    }
    setFrames(out);
    setMarks(autoMarks);
    setFrameIdx(0);
    setExtractorMsg('Loaded 6-frame reference walk strip with joint markers.');
  };

  useEffect(() => {
    loadDemoWalkStrip();
  }, []);

  // Draw current extracted frame + joint overlay
  useEffect(() => {
    const canvas = frameCanvasRef.current;
    const frame = frames[frameIdx];
    if (!canvas || !frame) return;
    canvas.width = frame.width;
    canvas.height = frame.height;
    const ctx = canvas.getContext('2d')!;
    ctx.putImageData(frame, 0, 0);

    const m = marks[frameIdx];
    if (m) {
      ctx.fillStyle = '#4fa8b8';
      ctx.fillRect(frame.width * 0.5 - 2, m.hipY - 2, 4, 4);
      ctx.fillStyle = '#d99b38';
      ctx.fillRect(m.footX - 2, m.footY - 2, 4, 4);
    }
  }, [frames, frameIdx, marks]);

  const handleVideoOrStripUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);

    if (file.type.startsWith('video/')) {
      const video = document.createElement('video');
      video.src = url;
      video.muted = true;
      await new Promise<void>((res) => {
        video.onloadedmetadata = () => res();
      });
      const count = 8;
      const w = 96;
      const h = Math.max(48, Math.round((video.videoHeight / video.videoWidth) * w));
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d')!;
      const extracted: ImageData[] = [];
      for (let i = 0; i < count; i++) {
        video.currentTime = (i / count) * Math.max(0.2, video.duration);
        await new Promise<void>((res) => {
          video.onseeked = () => res();
        });
        ctx.drawImage(video, 0, 0, w, h);
        extracted.push(ctx.getImageData(0, 0, w, h));
      }
      setFrames(extracted);
      setMarks({});
      setFrameIdx(0);
      setExtractorMsg(`Extracted ${extracted.length} video motion frames (${w}×${h}).`);
    } else {
      const img = new Image();
      img.onload = () => {
        // Split horizontal sprite strip (square-ish tiles)
        const tiles = Math.max(1, Math.min(12, Math.round(img.width / Math.max(16, img.height))));
        const tw = Math.floor(img.width / tiles);
        const th = img.height;
        const c = document.createElement('canvas');
        c.width = tw;
        c.height = th;
        const ctx = c.getContext('2d')!;
        const extracted: ImageData[] = [];
        for (let i = 0; i < tiles; i++) {
          ctx.clearRect(0, 0, tw, th);
          ctx.drawImage(img, i * tw, 0, tw, th, 0, 0, tw, th);
          extracted.push(ctx.getImageData(0, 0, tw, th));
        }
        setFrames(extracted);
        setMarks({});
        setFrameIdx(0);
        setExtractorMsg(`Sliced ${tiles} sprite frames (${tw}×${th}) from strip.`);
      };
      img.src = url;
    }
  };

  const handleMarkClick = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = frameCanvasRef.current;
    const frame = frames[frameIdx];
    if (!canvas || !frame) return;
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * frame.width;
    const py = ((e.clientY - rect.top) / rect.height) * frame.height;
    const prev = marks[frameIdx] ?? { hipY: frame.height * 0.5, footX: frame.width * 0.5, footY: frame.height * 0.85 };
    const nextMark =
      markMode === 'hip'
        ? { ...prev, hipY: py }
        : { ...prev, footX: px, footY: py };
    setMarks({ ...marks, [frameIdx]: nextMark });
  };

  const deriveGaitFromMarks = () => {
    const list = Object.values(marks);
    if (list.length < 2) {
      setExtractorMsg('Mark at least 2 frames first.');
      return;
    }
    const minFX = Math.min(...list.map((m) => m.footX));
    const maxFX = Math.max(...list.map((m) => m.footX));
    const minFY = Math.min(...list.map((m) => m.footY));
    const maxFY = Math.max(...list.map((m) => m.footY));
    const minHY = Math.min(...list.map((m) => m.hipY));
    const maxHY = Math.max(...list.map((m) => m.hipY));

    const derived: RigGaitParams = {
      ...gait,
      strideLength: Math.max(3, Math.min(14, Number(((maxFX - minFX) * 0.5).toFixed(2)))),
      stepHeight: Math.max(1.5, Math.min(8, Number(((maxFY - minFY) * 0.75).toFixed(2)))),
      torsoBob: Math.max(0.3, Math.min(3.5, Number(((maxHY - minHY) * 0.5).toFixed(2)))),
    };
    applyGaitToActive(derived);
    setExtractorMsg(
      `Derived procedural gait: stride=${derived.strideLength}px, step=${derived.stepHeight}px, bob=${derived.torsoBob}px`
    );
  };

  const loadLockedClip = (clip: LockedMotionClip) => {
    const img = new Image();
    img.onload = () => {
      const tw = Math.floor(img.width / clip.frameCount);
      const th = img.height;
      const c = document.createElement('canvas');
      c.width = tw;
      c.height = th;
      const ctx = c.getContext('2d')!;
      const extracted: ImageData[] = [];
      for (let i = 0; i < clip.frameCount; i++) {
        ctx.clearRect(0, 0, tw, th);
        ctx.drawImage(img, i * tw, 0, tw, th, 0, 0, tw, th);
        extracted.push(ctx.getImageData(0, 0, tw, th));
      }
      setArchetype(clip.archetype);
      setGait({ ...clip.gait });
      applyGaitToActive(clip.gait);
      setFrames(extracted);
      setMarks({ ...clip.keyMarks });
      setFrameIdx(0);
      setExtractorMsg(`Loaded locked reference clip "${clip.title}" (${clip.frameCount} frames, ${tw}×${th}).`);
    };
    img.src = resolveRefSrc(clip.stripPath);
  };

  const exportMotionJson = () => {
    const payload = JSON.stringify({ archetype, gait, keyframeMarks: marks }, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `terra-crucible-${archetype}-gait.json`;
    a.click();
  };

  return (
    <aside className="tc-studio-drawer" id="panel-rig-motion">
      <div className="tc-studio-header">
        <h2>Procedural Rig &amp; Motion Studio</h2>
        <button className="tc-btn" onClick={onClose}>Close</button>
      </div>

      <div className="tc-studio-body">
        <div className="tc-section">
          <div className="tc-section-title">Pixel-Element Articulated Entities</div>
          <div className="tc-controls-row" style={{ flexWrap: 'wrap' }}>
            <button
              id="btn-archetype-kaya"
              className={`tc-btn ${archetype === 'kaya' ? 'active' : ''}`}
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => {
                setArchetype('kaya');
                setGait({ ...DEFAULT_KAYA_GAIT });
              }}
            >
              <User size={13} /> Dr. Kaya
            </button>
            <button
              id="btn-archetype-crawler"
              className={`tc-btn ${archetype === 'crawler' ? 'active' : ''}`}
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => {
                setArchetype('crawler');
                setGait({ ...DEFAULT_CRAWLER_GAIT });
              }}
            >
              <Bot size={13} /> Crawler
            </button>
            <button
              id="btn-archetype-drone"
              className={`tc-btn ${archetype === 'drone' ? 'active' : ''}`}
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => {
                setArchetype('drone');
                setGait({ ...DEFAULT_DRONE_GAIT });
              }}
            >
              <Zap size={13} /> Arc Drone
            </button>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5 }}>
            <input
              type="checkbox"
              checked={autonomous}
              onChange={(e) => {
                setAutonomous(e.target.checked);
                for (const ent of sim.rigs.entities) {
                  if (ent.archetype === archetype) ent.autonomous = e.target.checked;
                }
              }}
            />
            Autonomous AI patrol (uncheck for WASD / Arrow control)
          </label>

          <button
            id="btn-spawn-rig"
            className="tc-btn primary"
            style={{ justifyContent: 'center', padding: '7px 10px' }}
            onClick={() => {
              sim.rigs.spawnEntity(
                archetype,
                Math.round(WORLD_WIDTH * 0.5),
                Math.round(WORLD_HEIGHT * (archetype === 'drone' ? 0.22 : 0.25)),
                autonomous,
                gait
              );
            }}
          >
            Spawn {archetype === 'kaya' ? 'Dr. Kaya' : archetype === 'drone' ? 'Arc-Maintenance Drone' : 'Survey Crawler Mk.II'} ({sim.rigs.entities.length} active)
          </button>
        </div>

        <div className="tc-section">
          <div className="tc-section-title">2-Bone IK &amp; Verlet Parameters</div>
          {(
            [
              ['Stride Length', 'strideLength', 2, 14, 0.25],
              ['Step Lift Height', 'stepHeight', 1, 8, 0.2],
              ['Torso Bob', 'torsoBob', 0, 3.5, 0.1],
              ['Velocity Lean', 'leanAngle', 0, 0.25, 0.01],
              ['Cycle Speed', 'cycleSpeed', 0.08, 0.75, 0.02],
              ['Verlet Damping', 'verletDamping', 0.75, 0.99, 0.01],
              ['Headlamp GI Power', 'headlightPower', 0, 1.8, 0.05],
            ] as const
          ).map(([label, key, min, max, step]) => (
            <div className="tc-slider-row" key={key}>
              <div className="tc-row-between">
                <span className="tc-mono-label">{label}</span>
                <span className="tc-mono-label">{gait[key].toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={min}
                max={max}
                step={step}
                value={gait[key]}
                onChange={(e) => applyGaitToActive({ ...gait, [key]: Number(e.target.value) })}
              />
            </div>
          ))}
        </div>

        <div className="tc-section">
          <div className="tc-section-title">Video / Frame-Strip Motion Extractor</div>
          <div className="tc-controls-row" style={{ flexWrap: 'wrap' }}>
            <label className="tc-btn" style={{ flex: 1, justifyContent: 'center' }}>
              <Upload size={12} /> Video / Strip
              <input
                type="file"
                accept="video/*,image/*"
                onChange={handleVideoOrStripUpload}
                style={{ display: 'none' }}
              />
            </label>
            <button className="tc-btn" onClick={loadDemoWalkStrip}>Demo Strip</button>
          </div>
          <div className="tc-controls-row" style={{ flexWrap: 'wrap' }}>
            {LOCKED_MOTION_CLIPS.map((clip) => (
              <button
                key={clip.id}
                id={`btn-clip-${clip.id}`}
                className="tc-btn"
                style={{ flex: 1, fontSize: 10.5, justifyContent: 'center' }}
                onClick={() => loadLockedClip(clip)}
              >
                {clip.archetype === 'kaya' ? 'Locked Kaya Strip' : 'Locked Crawler Strip'}
              </button>
            ))}
          </div>

          <canvas
            ref={frameCanvasRef}
            className="tc-preview-canvas"
            onPointerDown={handleMarkClick}
          />

          <div className="tc-row-between">
            <span className="tc-mono-label">Frame {frameIdx + 1}/{Math.max(1, frames.length)}</span>
            <div className="tc-controls-row">
              <button
                className={`tc-tool-mini ${markMode === 'foot' ? 'active' : ''}`}
                onClick={() => setMarkMode('foot')}
              >
                Mark Foot
              </button>
              <button
                className={`tc-tool-mini ${markMode === 'hip' ? 'active' : ''}`}
                onClick={() => setMarkMode('hip')}
              >
                Mark Hip
              </button>
            </div>
          </div>

          <input
            type="range"
            min={0}
            max={Math.max(0, frames.length - 1)}
            value={frameIdx}
            onChange={(e) => setFrameIdx(Number(e.target.value))}
          />

          <div className="tc-controls-row">
            <button
              className="tc-btn primary"
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={deriveGaitFromMarks}
            >
              <Play size={12} /> Derive Gait
            </button>
            <button className="tc-btn" onClick={exportMotionJson} title="Export Motion JSON">
              <Download size={12} /> JSON
            </button>
          </div>
          <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>{extractorMsg}</div>
        </div>
      </div>
    </aside>
  );
};
