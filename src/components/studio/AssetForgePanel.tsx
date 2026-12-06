import React, { useEffect, useRef, useState } from 'react';
import { Upload, Sparkles, Box, Stamp, Eye } from 'lucide-react';
import { SimulationEngine } from '../../engine/sim/SimulationEngine';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../../engine/sim/WorldGrid';
import { resolveRefSrc } from '../../data/embeddedRefs';
import {
  ForgedPixelAsset,
  computeNormalPreview,
  forgeAssetFromImage,
  spawnForgedRigidBody,
  stampForgedTerrain,
} from '../../engine/tools/AssetForge';

interface AssetForgePanelProps {
  sim: SimulationEngine;
  selectedId: number;
  initialRefPath?: string | null;
  onClose: () => void;
}

const BUILTIN_FORGE_REFS = [
  { label: 'Oak Crate', name: 'Oak Supply Crate', path: '/references/locked/master_prop_crate.png' },
  { label: 'Survey Rover', name: 'Survey Crawler', path: '/references/locked/master_entity_rover.png' },
  { label: 'Minecart', name: 'Iron Minecart', path: '/references/locked/prop_minecart_a.png' },
  { label: 'Arc Drone', name: 'Arc-Maintenance Drone', path: '/references/locked/entity_drone_arc.png' },
  { label: 'Storm Lantern', name: 'Storm Lantern', path: '/references/candidates/prop_lantern_a.png' },
  { label: 'Propane Tank', name: 'Propane Cylinder', path: '/references/candidates/prop_propane_a.png' },
  { label: 'Dr. Kaya', name: 'Dr. Kaya Statue', path: '/references/locked/master_protagonist_kaya.png' },
];

export const AssetForgePanel: React.FC<AssetForgePanelProps> = ({
  sim,
  selectedId,
  initialRefPath,
  onClose,
}) => {
  const [sourceUrl, setSourceUrl] = useState<string>(
    initialRefPath || '/references/candidates/prop_crate_a.png'
  );
  const [assetName, setAssetName] = useState('Oak Supply Crate');
  const [targetWidth, setTargetWidth] = useState(24);
  const [bgTolerance, setBgTolerance] = useState(28);
  const [stripBg, setStripBg] = useState(true);
  const [showNormals, setShowNormals] = useState(false);
  const [asset, setAsset] = useState<ForgedPixelAsset | null>(null);
  const [statusMsg, setStatusMsg] = useState('Loading reference asset...');

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (initialRefPath) setSourceUrl(initialRefPath);
  }, [initialRefPath]);

  const rebuildAsset = (img: HTMLImageElement, name: string, w: number, tol: number, strip: boolean) => {
    const forged = forgeAssetFromImage(img, name, w, tol, strip, sim.registry);
    setAsset(forged);
    setStatusMsg(`${forged.width}×${forged.height} px · ${forged.solidCount} active material pixels`);
  };

  useEffect(() => {
    let cancelled = false;
    const resolved = resolveRefSrc(sourceUrl);
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      loadedImgRef.current = img;
      rebuildAsset(img, assetName, targetWidth, bgTolerance, stripBg);
    };
    img.onerror = () => {
      if (cancelled) return;
      setStatusMsg(`Failed to decode image ${sourceUrl}`);
    };
    img.src = resolved;

    return () => {
      cancelled = true;
    };
  }, [sourceUrl]);

  useEffect(() => {
    if (loadedImgRef.current) {
      rebuildAsset(loadedImgRef.current, assetName, targetWidth, bgTolerance, stripBg);
    }
  }, [targetWidth, bgTolerance, stripBg]);

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !asset) return;
    canvas.width = asset.width;
    canvas.height = asset.height;
    const ctx = canvas.getContext('2d')!;
    const data = showNormals ? asset.normalsRgba : asset.rgba;
    const imgData = new ImageData(new Uint8ClampedArray(data), asset.width, asset.height);
    ctx.putImageData(imgData, 0, 0);
  }, [asset, showNormals]);

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setAssetName(file.name.replace(/\.[^.]+$/, ''));
    setSourceUrl(url);
  };

  const handlePaintPixel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!asset || e.buttons === 0) return;
    const canvas = previewCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const px = Math.floor(((e.clientX - rect.left) / rect.width) * asset.width);
    const py = Math.floor(((e.clientY - rect.top) / rect.height) * asset.height);
    if (px < 0 || px >= asset.width || py < 0 || py >= asset.height) return;

    const idx = py * asset.width + px;
    const paintId = e.button === 2 ? 0 : selectedId;
    asset.matId[idx] = paintId;

    const i4 = idx * 4;
    if (paintId === 0) {
      asset.rgba[i4 + 3] = 0;
    } else {
      const pBase = paintId * 4 * 3;
      asset.rgba[i4] = sim.registry.paletteRGB[pBase];
      asset.rgba[i4 + 1] = sim.registry.paletteRGB[pBase + 1];
      asset.rgba[i4 + 2] = sim.registry.paletteRGB[pBase + 2];
      asset.rgba[i4 + 3] = 255;
    }
    let cnt = 0;
    for (let i = 0; i < asset.matId.length; i++) if (asset.matId[i] !== 0) cnt++;
    const nextNormals = computeNormalPreview(asset.matId, asset.width, asset.height);
    setAsset({ ...asset, solidCount: cnt, normalsRgba: nextNormals });
  };

  return (
    <aside className="tc-studio-drawer" id="panel-asset-forge">
      <div className="tc-studio-header">
        <h2>Reference → Pixel Asset Forge</h2>
        <button className="tc-btn" onClick={onClose}>Close</button>
      </div>

      <div className="tc-studio-body">
        <div className="tc-section">
          <div className="tc-section-title">Reference Input</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {BUILTIN_FORGE_REFS.map((r) => (
              <button
                key={r.path}
                className={`tc-cat-pill ${sourceUrl === r.path ? 'active' : ''}`}
                onClick={() => {
                  setAssetName(r.name);
                  setSourceUrl(r.path);
                }}
              >
                {r.label}
              </button>
            ))}
          </div>
          <label className="tc-btn" style={{ justifyContent: 'center', marginTop: 4 }}>
            <Upload size={13} /> Upload Custom Reference PNG/JPG
            <input type="file" accept="image/*" onChange={handleUpload} style={{ display: 'none' }} />
          </label>
        </div>

        <div className="tc-section">
          <div className="tc-row-between">
            <span className="tc-section-title">Pixel Materialization Preview</span>
            <button
              className={`tc-tool-mini ${showNormals ? 'active' : ''}`}
              onClick={() => setShowNormals(!showNormals)}
              title="Toggle 2.5D Surface Normals"
            >
              <Eye size={11} /> {showNormals ? 'Normals' : 'Materials'}
            </button>
          </div>
          <canvas
            id="forge-preview-canvas"
            ref={previewCanvasRef}
            className="tc-preview-canvas"
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={handlePaintPixel}
            onPointerMove={handlePointerMoveSafe(handlePaintPixel)}
          />
          <div className="tc-mono-label">{statusMsg}</div>
          <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
            Tip: Click preview to paint pixels with selected element ({sim.registry.get(selectedId).name}); right-click to erase.
          </div>
        </div>

        <div className="tc-section">
          <div className="tc-section-title">Extraction Settings</div>
          <div className="tc-slider-row">
            <div className="tc-row-between">
              <span className="tc-mono-label">Asset Name</span>
            </div>
            <input
              className="tc-input"
              value={assetName}
              onChange={(e) => setAssetName(e.target.value)}
            />
          </div>

          <div className="tc-slider-row">
            <div className="tc-row-between">
              <span className="tc-mono-label">Target Width</span>
              <span className="tc-mono-label">{targetWidth} px</span>
            </div>
            <input
              type="range"
              min={12}
              max={64}
              value={targetWidth}
              onChange={(e) => setTargetWidth(Number(e.target.value))}
            />
          </div>

          <div className="tc-slider-row">
            <div className="tc-row-between">
              <span className="tc-mono-label">BG Chroma Tolerance</span>
              <span className="tc-mono-label">{bgTolerance}</span>
            </div>
            <input
              type="range"
              min={4}
              max={80}
              value={bgTolerance}
              onChange={(e) => setBgTolerance(Number(e.target.value))}
            />
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5 }}>
            <input
              type="checkbox"
              checked={stripBg}
              onChange={(e) => setStripBg(e.target.checked)}
            />
            Strip corner background color automatically
          </label>
        </div>

        <div className="tc-section">
          <div className="tc-section-title">Deploy into Simulation</div>
          <button
            id="btn-spawn-rigid-asset"
            className="tc-btn primary"
            style={{ justifyContent: 'center', padding: '7px 10px' }}
            disabled={!asset}
            onClick={() => {
              if (!asset) return;
              spawnForgedRigidBody(asset, sim, Math.round(WORLD_WIDTH * 0.5), Math.round(WORLD_HEIGHT * 0.22));
              setStatusMsg(`Spawned "${asset.name}" as Destructible Rigid Body!`);
            }}
          >
            <Box size={14} /> Spawn as Destructible Rigid Body
          </button>
          <button
            id="btn-stamp-terrain-asset"
            className="tc-btn"
            style={{ justifyContent: 'center', padding: '7px 10px' }}
            disabled={!asset}
            onClick={() => {
              if (!asset) return;
              stampForgedTerrain(asset, sim, Math.round(WORLD_WIDTH * 0.5), Math.round(WORLD_HEIGHT * 0.4));
              setStatusMsg(`Stamped "${asset.name}" directly into Cellular Grid!`);
            }}
          >
            <Stamp size={14} /> Stamp as Cellular World Pixels
          </button>
          <div style={{ fontSize: 10.5, color: 'var(--text-muted)', display: 'flex', gap: 5, alignItems: 'center' }}>
            <Sparkles size={12} /> Spawned rigid bodies use Marching Squares collision, float in water, conduct current, burn, and shatter pixel-by-pixel.
          </div>
        </div>
      </div>
    </aside>
  );
};

function handlePointerMoveSafe(
  fn: (e: React.PointerEvent<HTMLCanvasElement>) => void
): (e: React.PointerEvent<HTMLCanvasElement>) => void {
  return (e) => {
    if (e.buttons !== 0) fn(e);
  };
}
