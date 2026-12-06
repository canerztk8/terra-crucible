import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Compass,
} from 'lucide-react';
import { SimulationEngine } from '../engine/sim/SimulationEngine';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../engine/sim/WorldGrid';

interface MinimapRadarProps {
  sim: SimulationEngine;
  zoom: number;
  pan: { x: number; y: number };
  cssSize: { w: number; h: number };
  sectorCoord: [number, number];
  onSwitchSector: (sx: number, sy: number) => void;
  onPanChange: (nx: number, ny: number) => void;
}

const MINI_W = 144;
const MINI_H = 82;

export const MinimapRadar: React.FC<MinimapRadarProps> = ({
  sim,
  zoom,
  pan,
  cssSize,
  sectorCoord,
  onSwitchSector,
  onPanChange,
}) => {
  const miniCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    if (collapsed) return;
    const drawMini = () => {
      const c = miniCanvasRef.current;
      if (!c) return;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      const img = ctx.createImageData(MINI_W, MINI_H);
      const data = img.data;
      const matId = sim.grid.matId;
      const frozen = sim.grid.frozenMask;
      const pal = sim.registry.paletteRGB;

      for (let my = 0; my < MINI_H; my++) {
        const sy = Math.min(WORLD_HEIGHT - 1, ((my * WORLD_HEIGHT) / MINI_H) | 0);
        const sRow = sy * WORLD_WIDTH;
        const dRow = my * MINI_W;
        for (let mx = 0; mx < MINI_W; mx++) {
          const sx = Math.min(WORLD_WIDTH - 1, ((mx * WORLD_WIDTH) / MINI_W) | 0);
          const si = sRow + sx;
          const m = matId[si];
          const di = (dRow + mx) * 4;
          if (m === 0) {
            data[di] = 16;
            data[di + 1] = 20;
            data[di + 2] = frozen[si] ? 52 : 26;
            data[di + 3] = 240;
          } else {
            const p = m * 12;
            data[di] = pal[p];
            data[di + 1] = pal[p + 1];
            data[di + 2] = frozen[si] ? Math.min(255, pal[p + 2] + 90) : pal[p + 2];
            data[di + 3] = 255;
          }
        }
      }
      ctx.putImageData(img, 0, 0);

      // Camera frustum indicator when zoomed in
      if (zoom > 1.02) {
        const viewW = MINI_W / zoom;
        const viewH = MINI_H / zoom;
        const normPanX = -pan.x / Math.max(1, cssSize.w * zoom);
        const normPanY = -pan.y / Math.max(1, cssSize.h * zoom);
        const cx = MINI_W * (0.5 + normPanX) - viewW * 0.5;
        const cy = MINI_H * (0.5 + normPanY) - viewH * 0.5;
        ctx.strokeStyle = '#d99b38';
        ctx.lineWidth = 1.25;
        ctx.strokeRect(
          Math.max(1, Math.min(MINI_W - viewW - 1, cx)),
          Math.max(1, Math.min(MINI_H - viewH - 1, cy)),
          Math.max(6, viewW),
          Math.max(6, viewH)
        );
      }
    };

    drawMini();
    const id = window.setInterval(drawMini, 160);
    return () => window.clearInterval(id);
  }, [sim, zoom, pan, cssSize, collapsed, sectorCoord]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (zoom <= 1.02) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    onPanChange(-nx * cssSize.w * zoom, -ny * cssSize.h * zoom);
  };

  const [sx, sy] = sectorCoord;

  return (
    <div className="tc-minimap" id="minimap-radar">
      <div className="tc-minimap-head">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <Compass size={11} color="#d99b38" />
          <span className="tc-mono-label" id="sector-coord-badge">
            S({sx},{sy})
          </span>
        </span>
        <button
          id="btn-toggle-minimap"
          className="tc-tool-mini"
          style={{ padding: '1px 4px', fontSize: 10 }}
          onClick={() => setCollapsed((c) => !c)}
          title="Collapse / Expand Radar"
        >
          {collapsed ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
        </button>
      </div>

      {!collapsed && (
        <>
          <canvas
            ref={miniCanvasRef}
            width={MINI_W}
            height={MINI_H}
            onClick={handleCanvasClick}
            className="tc-minimap-canvas"
            title="World Minimap (click when zoomed to pan)"
          />
          <div className="tc-minimap-nav">
            <button
              id="btn-sector-w"
              className="tc-tool-mini"
              onClick={() => onSwitchSector(sx - 1, sy)}
              title="Travel West Sector (-X)"
            >
              <ArrowLeft size={10} />
            </button>
            <button
              id="btn-sector-n"
              className="tc-tool-mini"
              onClick={() => onSwitchSector(sx, sy - 1)}
              title="Travel Upper Atmosphere Sector (-Y)"
            >
              <ArrowUp size={10} />
            </button>
            <button
              id="btn-sector-s"
              className="tc-tool-mini"
              onClick={() => onSwitchSector(sx, sy + 1)}
              title="Travel Deep Cavern Sector (+Y)"
            >
              <ArrowDown size={10} />
            </button>
            <button
              id="btn-sector-e"
              className="tc-tool-mini"
              onClick={() => onSwitchSector(sx + 1, sy)}
              title="Travel East Sector (+X)"
            >
              <ArrowRight size={10} />
            </button>
          </div>
        </>
      )}
    </div>
  );
};
