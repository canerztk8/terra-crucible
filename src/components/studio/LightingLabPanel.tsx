import React from 'react';
import { DEFAULT_LIGHTING, LightingSettings } from '../../engine/render/WebGL2Renderer';

interface LightingLabPanelProps {
  lighting: LightingSettings;
  onChange: (next: LightingSettings) => void;
  refOverlayUrl: string | null;
  refOverlayOpacity: number;
  onOverlayChange: (url: string | null, opacity: number) => void;
  onClose: () => void;
}

export const LightingLabPanel: React.FC<LightingLabPanelProps> = ({
  lighting,
  onChange,
  refOverlayUrl,
  refOverlayOpacity,
  onOverlayChange,
  onClose,
}) => {
  const applyTimePreset = (
    sunAngle: number,
    skyIntensity: number,
    ambientFloor: number,
    shadowDepth: number
  ) => {
    onChange({ ...lighting, sunAngle, skyIntensity, ambientFloor, shadowDepth });
  };

  return (
    <aside className="tc-studio-drawer" id="panel-lighting-lab">
      <div className="tc-studio-header">
        <h2>2D Radiance Cascades &amp; Lighting Lab</h2>
        <button className="tc-btn" onClick={onClose}>Close</button>
      </div>

      <div className="tc-studio-body">
        <div className="tc-section">
          <div className="tc-section-title">Atmospheric Time Presets</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            <button className="tc-cat-pill" onClick={() => applyTimePreset(0.62, 1.08, 0.24, 0.48)}>
              Golden Hour
            </button>
            <button className="tc-cat-pill" onClick={() => applyTimePreset(1.42, 1.18, 0.28, 0.42)}>
              High Noon
            </button>
            <button className="tc-cat-pill" onClick={() => applyTimePreset(2.55, 0.72, 0.22, 0.56)}>
              Overcast Dusk
            </button>
            <button className="tc-cat-pill" onClick={() => applyTimePreset(-0.35, 0.22, 0.16, 0.68)}>
              Subterranean Night
            </button>
            <button className="tc-cat-pill" onClick={() => onChange({ ...DEFAULT_LIGHTING })}>
              Reset Default
            </button>
          </div>
        </div>

        <div className="tc-section">
          <div className="tc-section-title">Radiance Cascades &amp; Sky Shader</div>
          {(
            [
              ['Sun Angle (rad)', 'sunAngle', -0.6, 3.14, 0.02],
              ['Sky & Sun Intensity', 'skyIntensity', 0, 1.8, 0.02],
              ['Ambient Floor', 'ambientFloor', 0, 0.55, 0.01],
              ['Shadow Depth', 'shadowDepth', 0, 1.0, 0.02],
              ['GI Color Bounce', 'bounceStrength', 0, 1.0, 0.02],
              ['Cascade Interval (px)', 'intervalLength', 1.0, 3.5, 0.05],
              ['Interval Overlap', 'intervalOverlap', 0, 0.35, 0.01],
              ['2.5D Normal Relief', 'normalStrength', 0, 4.0, 0.1],
              ['HDR Bloom', 'bloomIntensity', 0, 1.4, 0.02],
              ['Filmic Exposure', 'exposure', 0.4, 2.0, 0.02],
            ] as const
          ).map(([label, key, min, max, step]) => (
            <div className="tc-slider-row" key={key}>
              <div className="tc-row-between">
                <span className="tc-mono-label">{label}</span>
                <span className="tc-mono-label">{lighting[key].toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={min}
                max={max}
                step={step}
                value={lighting[key]}
                onChange={(e) => onChange({ ...lighting, [key]: Number(e.target.value) })}
              />
            </div>
          ))}
        </div>

        <div className="tc-section">
          <div className="tc-section-title">Reference Lighting Comparison Overlay</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            <button
              className={`tc-cat-pill ${refOverlayUrl === '/references/candidates/world_ref_a.jpg' ? 'active' : ''}`}
              onClick={() => onOverlayChange('/references/candidates/world_ref_a.jpg', Math.max(0.25, refOverlayOpacity || 0.35))}
            >
              World Ref A
            </button>
            <button
              className={`tc-cat-pill ${refOverlayUrl === '/references/candidates/world_ref_b.jpg' ? 'active' : ''}`}
              onClick={() => onOverlayChange('/references/candidates/world_ref_b.jpg', Math.max(0.25, refOverlayOpacity || 0.35))}
            >
              World Ref B
            </button>
            <button
              className={`tc-cat-pill ${refOverlayUrl === '/references/candidates/world_ref_c.jpg' ? 'active' : ''}`}
              onClick={() => onOverlayChange('/references/candidates/world_ref_c.jpg', Math.max(0.25, refOverlayOpacity || 0.35))}
            >
              World Ref C
            </button>
            <button
              className="tc-cat-pill"
              onClick={() => onOverlayChange(null, 0)}
            >
              Hide Overlay
            </button>
          </div>
          <div className="tc-slider-row">
            <div className="tc-row-between">
              <span className="tc-mono-label">Overlay Opacity</span>
              <span className="tc-mono-label">{Math.round(refOverlayOpacity * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={0.85}
              step={0.05}
              value={refOverlayOpacity}
              onChange={(e) => onOverlayChange(refOverlayUrl, Number(e.target.value))}
            />
          </div>
        </div>
      </div>
    </aside>
  );
};
