import React, { useState } from 'react';
import { Download, Layers, Upload, X } from 'lucide-react';
import { LightingSettings } from '../engine/render/WebGL2Renderer';
import { NpcSpawnConfig, PresetId } from '../engine/sim/Presets';
import { SimulationEngine } from '../engine/sim/SimulationEngine';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../engine/sim/WorldGrid';
import {
  BLUEPRINT_LIST,
  BlueprintId,
  deserializeWorld,
  serializeWorld,
  stampBlueprint,
} from '../engine/sim/WorldSerializer';

interface WorldIOModalProps {
  sim: SimulationEngine;
  lighting: LightingSettings;
  presetId: PresetId;
  npcConfig: NpcSpawnConfig;
  onRestoredWorld: (meta: { lighting?: LightingSettings; presetId?: PresetId; npcConfig?: NpcSpawnConfig }) => void;
  onHistoryChanged: () => void;
  onClose: () => void;
}

export const WorldIOModal: React.FC<WorldIOModalProps> = ({
  sim,
  lighting,
  presetId,
  npcConfig,
  onRestoredWorld,
  onHistoryChanged,
  onClose,
}) => {
  const [jsonText, setJsonText] = useState('');
  const [status, setStatus] = useState('');

  const handleExportDownload = () => {
    const json = serializeWorld(sim, lighting, presetId, npcConfig);
    setJsonText(json);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `terra-crucible-${presetId}-${Date.now()}.tcworld.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatus(`Exported ${WORLD_WIDTH}×${WORLD_HEIGHT} RLE snapshot (${(json.length / 1024).toFixed(1)} KB).`);
  };

  const handleImportJson = (raw: string) => {
    try {
      const meta = deserializeWorld(sim, raw);
      sim.history.clear();
      onRestoredWorld(meta);
      onHistoryChanged();
      setStatus('World file loaded & thermal/pH buffers restored.');
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Failed to parse .tcworld.json');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setJsonText(text);
    handleImportJson(text);
  };

  const handleStamp = (id: BlueprintId) => {
    stampBlueprint(sim, id, Math.round(WORLD_WIDTH * 0.5), Math.round(WORLD_HEIGHT * 0.48));
    onHistoryChanged();
    const bp = BLUEPRINT_LIST.find((b) => b.id === id);
    setStatus(`Stamped "${bp?.name ?? id}" at canvas center (Ctrl+Z to Undo).`);
  };

  return (
    <div className="tc-modal-backdrop" id="world-io-modal" onClick={onClose}>
      <div className="tc-modal tc-world-modal" onClick={(e) => e.stopPropagation()}>
        <div className="tc-modal-head">
          <div>
            <h2>Engineering Blueprints &amp; Save / Load (.tcworld.json)</h2>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
              Stamp pre-wired machines &amp; reactor labs onto the grid or export/import compressed RLE world states.
            </div>
          </div>
          <button id="btn-close-world-io" className="tc-btn" onClick={onClose}>
            <X size={13} /> Close
          </button>
        </div>

        <div className="tc-modal-body">
          <div style={{ marginBottom: 14 }}>
            <div className="tc-section-title" style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
              <Layers size={13} color="#d99b38" /> Engineering Blueprint Stamps (Stamps at Center)
            </div>
            <div className="tc-world-grid">
              {BLUEPRINT_LIST.map((bp) => (
                <button
                  key={bp.id}
                  id={`btn-stamp-${bp.id}`}
                  className="tc-world-card"
                  onClick={() => handleStamp(bp.id)}
                >
                  <div className="tc-row-between">
                    <strong>{bp.name}</strong>
                    <span className="tc-badge">
                      {bp.width}×{bp.height}
                    </span>
                  </div>
                  <p>{bp.description}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="tc-section">
            <div className="tc-section-title">World Snapshot Export / Import (.tcworld.json)</div>
            <div className="tc-controls-row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button id="btn-export-world" className="tc-btn primary" onClick={handleExportDownload}>
                <Download size={13} /> Export .tcworld.json
              </button>
              <label className="tc-btn" style={{ cursor: 'pointer' }}>
                <Upload size={13} /> Import File
                <input
                  type="file"
                  accept=".json,.tcworld.json"
                  style={{ display: 'none' }}
                  onChange={handleFileUpload}
                />
              </label>
              <button
                id="btn-load-json-text"
                className="tc-btn"
                disabled={!jsonText.trim()}
                onClick={() => handleImportJson(jsonText)}
              >
                Load Pasted JSON
              </button>
            </div>
            <textarea
              className="tc-input"
              rows={4}
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              placeholder="Exported .tcworld.json payload appears here, or paste JSON to load..."
              style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, resize: 'vertical' }}
            />
            {status && (
              <div className="tc-mono-label" style={{ color: 'var(--accent-brass)' }} id="world-io-status">
                {status}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
