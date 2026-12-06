import React from 'react';
import { ElementDef } from '../engine/elements/types';
import { CHUNK_COUNT } from '../engine/sim/WorldGrid';

export interface TelemetryData {
  x: number;
  y: number;
  inBounds: boolean;
  element: ElementDef | null;
  temp: number;
  pressure: number;
  charge: number;
  rigidId: number;
  fps: number;
  activeChunks: number;
  activeParticles: number;
  rigidBodies: number;
  rigsCount: number;
}

interface TelemetryHUDProps {
  telemetry: TelemetryData;
  selectedElement: ElementDef;
  usesFloatGI: boolean;
}

export const TelemetryHUD: React.FC<TelemetryHUDProps> = ({
  telemetry,
  selectedElement,
  usesFloatGI,
}) => {
  return (
    <>
      <div className="tc-telemetry" id="telemetry-hud">
        <div className="tc-telemetry-top">
          <span>
            {telemetry.inBounds && telemetry.element
              ? `${telemetry.element.name} [${telemetry.element.formula}]`
              : 'Out of Bounds'}
          </span>
          <span>{telemetry.fps.toFixed(0)} FPS</span>
        </div>
        <div className="tc-telemetry-sub">
          {telemetry.inBounds
            ? `(${telemetry.x}, ${telemetry.y}) · ${telemetry.temp.toFixed(1)}°C · ${
                telemetry.element ? `${telemetry.element.density} kg/m³` : ''
              } · P=${telemetry.pressure.toFixed(1)}`
            : 'Move pointer over Crucible grid'}
        </div>
        <div className="tc-telemetry-sub">
          Chunks {telemetry.activeChunks}/{CHUNK_COUNT} · Cells {(telemetry.activeParticles / 1000).toFixed(1)}k ·
          Bodies {telemetry.rigidBodies} · Rigs {telemetry.rigsCount} ·{' '}
          {usesFloatGI ? 'RGBA16F GI' : 'RGBA8 GI'}
        </div>
      </div>

      <div className="tc-active-badge">
        <span
          className="tc-el-swatch"
          style={{ background: selectedElement.colors[0] ?? '#808080' }}
        />
        <span>
          <strong>{selectedElement.name}</strong>{' '}
          <span style={{ color: '#9ba3af', fontFamily: 'var(--font-mono)', fontSize: 10 }}>
            {selectedElement.formula} · {selectedElement.state.toUpperCase()} ·{' '}
            {selectedElement.density} kg/m³
          </span>
        </span>
      </div>
    </>
  );
};
