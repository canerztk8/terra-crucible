import React, { useEffect, useRef, useState } from 'react';
import { SimulationEngine } from '../engine/sim/SimulationEngine';
import { SymmetryMode, WORLD_HEIGHT, WORLD_WIDTH } from '../engine/sim/WorldGrid';
import { LightingSettings, ViewMode, WebGL2Renderer } from '../engine/render/WebGL2Renderer';
import { BrushShape, BrushTool } from './ElementPalette';
import { TelemetryData } from './TelemetryHUD';
import { resolveRefSrc } from '../data/embeddedRefs';
import { MinimapRadar } from './MinimapRadar';

interface SandboxViewportProps {
  sim: SimulationEngine;
  selectedId: number;
  tool: BrushTool;
  brushSize: number;
  brushShape: BrushShape;
  replaceMode: boolean;
  symmetry: SymmetryMode;
  paused: boolean;
  speed: number;
  viewMode: ViewMode;
  lighting: LightingSettings;
  sectorCoord: [number, number];
  onSwitchSector: (sx: number, sy: number) => void;
  onHistoryChange?: () => void;
  controlKaya?: boolean;
  refOverlayUrl: string | null;
  refOverlayOpacity: number;
  onTelemetry: (data: TelemetryData) => void;
  onRendererReady?: (usesFloatGI: boolean) => void;
  onRendererError?: (err: string) => void;
}

export const SandboxViewport: React.FC<SandboxViewportProps> = ({
  sim,
  selectedId,
  tool,
  brushSize,
  brushShape,
  replaceMode,
  symmetry,
  paused,
  speed,
  viewMode,
  lighting,
  sectorCoord,
  onSwitchSector,
  onHistoryChange,
  controlKaya = false,
  refOverlayUrl,
  refOverlayOpacity,
  onTelemetry,
  onRendererReady,
  onRendererError,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<WebGL2Renderer | null>(null);
  const stepAccumRef = useRef(0);
  const touchPtsRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ dist: number; zoom: number; midX: number; midY: number } | null>(null);

  const stateRef = useRef({
    selectedId,
    tool,
    brushSize,
    brushShape,
    replaceMode,
    symmetry,
    paused,
    speed,
    viewMode,
    lighting,
    onHistoryChange,
  });
  stateRef.current = {
    selectedId,
    tool,
    brushSize,
    brushShape,
    replaceMode,
    symmetry,
    paused,
    speed,
    viewMode,
    lighting,
    onHistoryChange,
  };

  const pointerRef = useRef({
    down: false,
    button: 0,
    x: -1,
    y: -1,
    lastX: -1,
    lastY: -1,
    lineStartX: -1,
    lineStartY: -1,
  });

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [cssSize, setCssSize] = useState<{ w: number; h: number }>({ w: 896, h: 512 });
  const [linePreview, setLinePreview] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const zoomRef = useRef(1);
  const panRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  zoomRef.current = zoom;
  panRef.current = pan;

  const panDragRef = useRef<{
    active: boolean;
    startClientX: number;
    startClientY: number;
    startPanX: number;
    startPanY: number;
  }>({
    active: false,
    startClientX: 0,
    startClientY: 0,
    startPanX: 0,
    startPanY: 0,
  });

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const scale = Math.min((rect.width - 4) / WORLD_WIDTH, (rect.height - 4) / WORLD_HEIGHT);
      const w = Math.max(256, Math.floor(WORLD_WIDTH * scale));
      const h = Math.max(160, Math.floor(WORLD_HEIGHT * scale));
      setCssSize({ w, h });
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const clampPan = (px: number, py: number, z: number): { x: number; y: number } => {
    if (z <= 1.01) return { x: 0, y: 0 };
    const maxX = cssSize.w * (z - 1) * 0.55;
    const maxY = cssSize.h * (z - 1) * 0.55;
    return {
      x: Math.max(-maxX, Math.min(maxX, px)),
      y: Math.max(-maxY, Math.min(maxY, py)),
    };
  };

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const prevZ = zoomRef.current;
      const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
      const nextZ = Math.max(1, Math.min(6, Number((prevZ * factor).toFixed(3))));
      if (nextZ <= 1.01) {
        setZoom(1);
        setPan({ x: 0, y: 0 });
        return;
      }
      const rect = wrap.getBoundingClientRect();
      const relX = e.clientX - (rect.left + rect.width * 0.5);
      const relY = e.clientY - (rect.top + rect.height * 0.5);
      const ratio = nextZ / prevZ;
      const curPan = panRef.current;
      const nextPan = clampPan(
        relX - (relX - curPan.x) * ratio,
        relY - (relY - curPan.y) * ratio,
        nextZ
      );
      setZoom(nextZ);
      setPan(nextPan);
    };
    wrap.addEventListener('wheel', onWheel, { passive: false });
    return () => wrap.removeEventListener('wheel', onWheel);
  }, [cssSize]);

  const controlKayaRef = useRef(controlKaya);
  controlKayaRef.current = controlKaya;

  // Initialize WebGL2 Renderer & run simulation/render RAF loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = WORLD_WIDTH;
    canvas.height = WORLD_HEIGHT;

    let renderer: WebGL2Renderer;
    try {
      renderer = new WebGL2Renderer(canvas);
      rendererRef.current = renderer;
      onRendererReady?.(renderer.usesFloatGI);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      onRendererError?.(msg);
      return;
    }

    let rafId = 0;
    let frames = 0;
    let fps = 60;
    let lastFpsTime = performance.now();

    const frame = () => {
      const s = stateRef.current;

      if (!s.paused) {
        stepAccumRef.current += Math.max(0.05, s.speed);
        let maxSub = 4;
        while (stepAccumRef.current >= 1 && maxSub-- > 0) {
          sim.step();
          stepAccumRef.current -= 1;
        }
        if (stepAccumRef.current > 4) stepAccumRef.current = 0;
      }

      // Apply continuous held-pointer brushes (erase, heat, cool, wind, freeze)
      const ptr = pointerRef.current;
      if (controlKayaRef.current && ptr.x >= 0 && ptr.y >= 0) {
        const k = sim.rigs.entities.find((ent) => ent.archetype === 'kaya' && !ent.autonomous);
        if (k) {
          sim.rigs.controls.aimAngle = Math.atan2(ptr.y - (k.y - 12), ptr.x - k.x);
        }
      }
      if (ptr.down && !panDragRef.current.active && ptr.x >= 0 && ptr.y >= 0) {
        if (ptr.button === 2 && s.tool !== 'freeze') {
          sim.grid.paintLine(ptr.lastX, ptr.lastY, ptr.x, ptr.y, s.brushSize, 0, s.brushShape, true, s.symmetry);
        } else if (s.tool === 'erase') {
          sim.grid.paintLine(ptr.lastX, ptr.lastY, ptr.x, ptr.y, s.brushSize, 0, s.brushShape, true, s.symmetry);
        } else if (s.tool === 'heat') {
          sim.grid.applyThermalBrush(ptr.x, ptr.y, s.brushSize + 2, 165);
        } else if (s.tool === 'cool') {
          sim.grid.applyThermalBrush(ptr.x, ptr.y, s.brushSize + 2, -95);
        } else if (s.tool === 'wind') {
          const dvx = (ptr.x - ptr.lastX) * 1.4;
          const dvy = (ptr.y - ptr.lastY) * 1.4;
          sim.pressure.addImpulse(ptr.x, ptr.y, s.brushSize + 6, 3.0, dvx, dvy);
        } else if (s.tool === 'freeze') {
          sim.grid.paintFreezeZone(ptr.x, ptr.y, s.brushSize, ptr.button !== 2, s.symmetry);
        }
      }

      renderer.render(sim, s.viewMode, s.lighting, canvas.width, canvas.height);

      // Crisp 60fps overlay canvas for Optical Laser/Solar Rays (#8) and Symmetry Axes (#45)
      const ov = overlayCanvasRef.current;
      if (ov) {
        const octx = ov.getContext('2d');
        if (octx) {
          octx.clearRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
          if (s.symmetry === 'x' || s.symmetry === 'xy') {
            octx.save();
            octx.strokeStyle = 'rgba(217, 155, 56, 0.42)';
            octx.setLineDash([4, 4]);
            octx.lineWidth = 1;
            octx.beginPath();
            octx.moveTo(WORLD_WIDTH * 0.5, 0);
            octx.lineTo(WORLD_WIDTH * 0.5, WORLD_HEIGHT);
            octx.stroke();
            octx.restore();
          }
          if (s.symmetry === 'y' || s.symmetry === 'xy') {
            octx.save();
            octx.strokeStyle = 'rgba(217, 155, 56, 0.42)';
            octx.setLineDash([4, 4]);
            octx.lineWidth = 1;
            octx.beginPath();
            octx.moveTo(0, WORLD_HEIGHT * 0.5);
            octx.lineTo(WORLD_WIDTH, WORLD_HEIGHT * 0.5);
            octx.stroke();
            octx.restore();
          }
          for (const beam of sim.optics.beams) {
            octx.save();
            octx.strokeStyle = beam.color;
            octx.lineWidth = Math.max(1.2, beam.intensity * 1.6);
            octx.beginPath();
            octx.moveTo(beam.x0, beam.y0);
            octx.lineTo(beam.x1, beam.y1);
            octx.stroke();
            octx.restore();
          }
        }
      }

      frames++;
      const now = performance.now();
      if (now - lastFpsTime >= 350) {
        fps = (frames * 1000) / (now - lastFpsTime);
        frames = 0;
        lastFpsTime = now;
      }

      const px = ptr.x;
      const py = ptr.y;
      const inBounds = sim.grid.inBounds(px, py);
      let el = null;
      let temp = 20;
      let pressureVal = 0;
      let chargeVal = 0;
      let rigidId = 0;
      if (inBounds) {
        const idx = py * WORLD_WIDTH + px;
        el = sim.registry.get(sim.grid.matId[idx]);
        temp = sim.grid.temp[idx];
        chargeVal = sim.grid.charge[idx];
        rigidId = sim.grid.rigidMask[idx];
        pressureVal = sim.pressure.sampleWindAt(px, py)[2];
      }

      onTelemetry({
        x: px,
        y: py,
        inBounds,
        element: el,
        temp,
        pressure: pressureVal,
        charge: chargeVal,
        rigidId,
        fps,
        activeChunks: sim.grid.activeChunks,
        activeParticles: sim.grid.activeParticles,
        rigidBodies: sim.rigidBodies.bodies.length,
        rigsCount: sim.rigs.entities.length,
      });

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      renderer.dispose();
    };
  }, [sim]);

  // Keyboard movement for manual rig control (WASD / Arrow)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') sim.rigs.controls.left = true;
      if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') sim.rigs.controls.right = true;
      if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') sim.rigs.controls.jump = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') sim.rigs.controls.left = false;
      if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') sim.rigs.controls.right = false;
      if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') sim.rigs.controls.jump = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [sim]);

  const toSimCoords = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(WORLD_WIDTH - 1, Math.floor(((e.clientX - rect.left) / rect.width) * WORLD_WIDTH)));
    const y = Math.max(0, Math.min(WORLD_HEIGHT - 1, Math.floor(((e.clientY - rect.top) / rect.height) * WORLD_HEIGHT)));
    return [x, y];
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    sim.sound.unlock();
    const s = stateRef.current;

    if (e.pointerType === 'touch') {
      touchPtsRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touchPtsRef.current.size === 2) {
        const pts = [...touchPtsRef.current.values()];
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        pinchRef.current = {
          dist: Math.max(1, dist),
          zoom: zoomRef.current,
          midX: (pts[0].x + pts[1].x) * 0.5,
          midY: (pts[0].y + pts[1].y) * 0.5,
        };
        pointerRef.current.down = false;
        return;
      }
    }

    if (e.button === 1 || (e.button === 0 && (e.altKey || s.tool === 'pan'))) {
      e.preventDefault();
      panDragRef.current = {
        active: true,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPanX: panRef.current.x,
        startPanY: panRef.current.y,
      };
      return;
    }

    const [x, y] = toSimCoords(e);
    const ptr = pointerRef.current;
    ptr.down = true;
    ptr.button = e.button;
    ptr.x = x;
    ptr.y = y;
    ptr.lastX = x;
    ptr.lastY = y;

    if (
      e.button === 2 ||
      s.tool === 'paint' ||
      s.tool === 'erase' ||
      s.tool === 'line' ||
      s.tool === 'fill' ||
      s.tool === 'blast' ||
      s.tool === 'freeze'
    ) {
      sim.history.pushSnapshot(sim.grid, sim.ambientTemp);
      s.onHistoryChange?.();
    }

    if (s.tool === 'freeze') {
      sim.grid.paintFreezeZone(x, y, s.brushSize, e.button !== 2, s.symmetry);
    } else if (e.button === 2 || s.tool === 'erase') {
      sim.grid.paintBrush(x, y, s.brushSize, 0, s.brushShape, true, s.symmetry);
    } else if (s.tool === 'paint') {
      sim.grid.paintBrush(x, y, s.brushSize, s.selectedId, s.brushShape, s.replaceMode, s.symmetry);
    } else if (s.tool === 'line') {
      ptr.lineStartX = x;
      ptr.lineStartY = y;
      setLinePreview({ x0: x, y0: y, x1: x, y1: y });
    } else if (s.tool === 'fill') {
      const fillPts = sim.grid.getSymmetricPoints(x, y, s.symmetry);
      for (const [fx, fy] of fillPts) sim.grid.floodFill(fx, fy, s.selectedId);
    } else if (s.tool === 'blast') {
      const blastPts = sim.grid.getSymmetricPoints(x, y, s.symmetry);
      for (const [bx, by] of blastPts) sim.detonate(bx, by, Math.max(4, s.brushSize * 0.9), 2200);
    } else if (s.tool === 'heat') {
      sim.grid.applyThermalBrush(x, y, s.brushSize + 2, 240);
    } else if (s.tool === 'cool') {
      sim.grid.applyThermalBrush(x, y, s.brushSize + 2, -130);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch' && touchPtsRef.current.has(e.pointerId)) {
      touchPtsRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touchPtsRef.current.size === 2 && pinchRef.current) {
        const pts = [...touchPtsRef.current.values()];
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const midX = (pts[0].x + pts[1].x) * 0.5;
        const midY = (pts[0].y + pts[1].y) * 0.5;
        const nz = Math.max(1, Math.min(6, pinchRef.current.zoom * (dist / pinchRef.current.dist)));
        const dx = midX - pinchRef.current.midX;
        const dy = midY - pinchRef.current.midY;
        pinchRef.current.midX = midX;
        pinchRef.current.midY = midY;
        setZoom(nz);
        setPan(clampPan(panRef.current.x + dx, panRef.current.y + dy, nz));
        return;
      }
    }

    if (panDragRef.current.active) {
      const dx = e.clientX - panDragRef.current.startClientX;
      const dy = e.clientY - panDragRef.current.startClientY;
      setPan(
        clampPan(panDragRef.current.startPanX + dx, panDragRef.current.startPanY + dy, zoomRef.current)
      );
      return;
    }

    const [x, y] = toSimCoords(e);
    const ptr = pointerRef.current;
    const prevX = ptr.x >= 0 ? ptr.x : x;
    const prevY = ptr.y >= 0 ? ptr.y : y;
    ptr.lastX = prevX;
    ptr.lastY = prevY;
    ptr.x = x;
    ptr.y = y;

    const s = stateRef.current;
    if (ptr.down) {
      if (s.tool === 'freeze') {
        sim.grid.paintFreezeZone(x, y, s.brushSize, ptr.button !== 2, s.symmetry);
      } else if (ptr.button === 2 || s.tool === 'erase') {
        sim.grid.paintLine(prevX, prevY, x, y, s.brushSize, 0, s.brushShape, true, s.symmetry);
      } else if (s.tool === 'paint') {
        sim.grid.paintLine(prevX, prevY, x, y, s.brushSize, s.selectedId, s.brushShape, s.replaceMode, s.symmetry);
      } else if (s.tool === 'line' && ptr.lineStartX >= 0) {
        setLinePreview({ x0: ptr.lineStartX, y0: ptr.lineStartY, x1: x, y1: y });
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch') {
      touchPtsRef.current.delete(e.pointerId);
      if (touchPtsRef.current.size < 2) pinchRef.current = null;
    }

    if (panDragRef.current.active) {
      panDragRef.current.active = false;
      return;
    }
    const ptr = pointerRef.current;
    const s = stateRef.current;
    if (ptr.down && s.tool === 'line' && ptr.lineStartX >= 0) {
      const [x, y] = toSimCoords(e);
      sim.grid.paintLine(
        ptr.lineStartX,
        ptr.lineStartY,
        x,
        y,
        s.brushSize,
        s.selectedId,
        s.brushShape,
        s.replaceMode,
        s.symmetry
      );
      setLinePreview(null);
    }
    ptr.down = false;
    ptr.lineStartX = -1;
    ptr.lineStartY = -1;
  };

  return (
    <div ref={wrapRef} className="tc-canvas-wrap">
      <div
        className="tc-viewport-transform"
        style={{
          width: cssSize.w,
          height: cssSize.h,
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
        }}
      >
        <canvas
          id="terra-crucible-canvas"
          ref={canvasRef}
          className={`tc-sim-canvas ${tool === 'pan' ? 'cursor-grab' : ''}`}
          style={{ width: cssSize.w, height: cssSize.h, touchAction: 'none' }}
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        />

        <canvas
          ref={overlayCanvasRef}
          width={WORLD_WIDTH}
          height={WORLD_HEIGHT}
          className="tc-overlay-canvas"
          style={{ width: cssSize.w, height: cssSize.h }}
        />

        {linePreview && (
          <svg
            style={{
              position: 'absolute',
              inset: 0,
              width: cssSize.w,
              height: cssSize.h,
              pointerEvents: 'none',
            }}
            viewBox={`0 0 ${WORLD_WIDTH} ${WORLD_HEIGHT}`}
            preserveAspectRatio="xMidYMid meet"
          >
            <line
              x1={linePreview.x0}
              y1={linePreview.y0}
              x2={linePreview.x1}
              y2={linePreview.y1}
              stroke="#d99b38"
              strokeWidth={1.5}
              strokeDasharray="3 2"
            />
          </svg>
        )}

        {refOverlayUrl && refOverlayOpacity > 0.01 && (
          <div
            className="tc-ref-overlay"
            style={{ width: cssSize.w, height: cssSize.h, opacity: refOverlayOpacity }}
          >
            <img src={resolveRefSrc(refOverlayUrl)} alt="Reference lighting comparison overlay" />
          </div>
        )}
      </div>

      <MinimapRadar
        sim={sim}
        zoom={zoom}
        pan={pan}
        cssSize={cssSize}
        sectorCoord={sectorCoord}
        onSwitchSector={onSwitchSector}
        onPanChange={(nx, ny) => setPan(clampPan(nx, ny, zoomRef.current))}
      />

      <div className="tc-zoom-controls" id="zoom-controls">
        <button
          id="btn-zoom-out"
          className="tc-tool-mini"
          onClick={() => {
            const nz = Math.max(1, Number((zoom / 1.25).toFixed(2)));
            setZoom(nz);
            setPan(clampPan(pan.x, pan.y, nz));
          }}
          title="Zoom Out"
        >
          -
        </button>
        <button
          id="btn-zoom-reset"
          className="tc-tool-mini"
          onClick={() => {
            setZoom(1);
            setPan({ x: 0, y: 0 });
          }}
          title="Reset Camera Fit (100%)"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          id="btn-zoom-in"
          className="tc-tool-mini"
          onClick={() => {
            const nz = Math.min(6, Number((zoom * 1.25).toFixed(2)));
            setZoom(nz);
            setPan(clampPan(pan.x, pan.y, nz));
          }}
          title="Zoom In (or Mouse Wheel)"
        >
          +
        </button>
      </div>
    </div>
  );
};
