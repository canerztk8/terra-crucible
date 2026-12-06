import React from 'react';
import { Bot, Layers, Map as MapIcon, Sun, Trash2, User, X, Zap } from 'lucide-react';
import { BACKDROP_LIST, BackdropId } from '../engine/render/WebGL2Renderer';
import { NpcSpawnConfig, PRESET_LIST, PresetId } from '../engine/sim/Presets';

interface WorldSetupModalProps {
  openPresetId: PresetId;
  activeBackdrop: BackdropId;
  npcConfig: NpcSpawnConfig;
  activeRigsCount: number;
  onSelectPreset: (id: PresetId) => void;
  onSelectBackdrop: (id: BackdropId) => void;
  onUpdateNpcConfig: (next: NpcSpawnConfig, applyLive?: boolean) => void;
  onRemoveAllNpcs: () => void;
  onClose: () => void;
}

export const WorldSetupModal: React.FC<WorldSetupModalProps> = ({
  openPresetId,
  activeBackdrop,
  npcConfig,
  activeRigsCount,
  onSelectPreset,
  onSelectBackdrop,
  onUpdateNpcConfig,
  onRemoveAllNpcs,
  onClose,
}) => {
  const emptyMaps = PRESET_LIST.filter((p) => p.category === 'empty');
  const readyMaps = PRESET_LIST.filter((p) => p.category === 'ready');

  return (
    <div className="tc-modal-backdrop" id="world-setup-modal" onClick={onClose}>
      <div className="tc-modal tc-world-modal" onClick={(e) => e.stopPropagation()}>
        <div className="tc-modal-head">
          <div>
            <h2>Maps, Backdrops &amp; Optional NPCs</h2>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
              Switch between blank canvases or ready-made 896×512 physics dioramas, customize atmosphere, and choose whether any NPCs spawn.
            </div>
          </div>
          <button id="btn-close-world-modal" className="tc-btn" onClick={onClose}>
            <X size={13} /> Close
          </button>
        </div>

        <div className="tc-modal-body">
          {/* 1. Empty & Open Canvas Maps */}
          <div style={{ marginBottom: 14 }}>
            <div className="tc-section-title" style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
              <Layers size={13} color="#d99b38" /> Blank / Open Maps (Boş Haritalar)
            </div>
            <div className="tc-world-grid">
              {emptyMaps.map((p) => (
                <button
                  key={p.id}
                  id={`map-card-${p.id}`}
                  className={`tc-world-card ${openPresetId === p.id ? 'active' : ''}`}
                  onClick={() => onSelectPreset(p.id)}
                >
                  <div className="tc-row-between">
                    <strong>{p.name}</strong>
                    <span className="tc-badge" style={{ borderColor: '#4fa8b8', color: '#8fd5e2' }}>EMPTY</span>
                  </div>
                  <p>{p.subtitle}</p>
                </button>
              ))}
            </div>
          </div>

          {/* 2. Ready-Made Science Dioramas */}
          <div style={{ marginBottom: 14 }}>
            <div className="tc-section-title" style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
              <MapIcon size={13} color="#d99b38" /> Ready-Made Science Dioramas (Hazır Haritalar)
            </div>
            <div className="tc-world-grid">
              {readyMaps.map((p) => (
                <button
                  key={p.id}
                  id={`map-card-${p.id}`}
                  className={`tc-world-card ${openPresetId === p.id ? 'active' : ''}`}
                  onClick={() => onSelectPreset(p.id)}
                >
                  <div className="tc-row-between">
                    <strong>{p.name}</strong>
                    {openPresetId === p.id && <span className="tc-badge locked">ACTIVE</span>}
                  </div>
                  <p>{p.subtitle}</p>
                </button>
              ))}
            </div>
          </div>

          {/* 3. Independent Backdrop Selector */}
          <div style={{ marginBottom: 14 }}>
            <div className="tc-section-title" style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
              <Sun size={13} color="#d99b38" /> Live Background / Atmosphere (Haritayı Silmeden Değişir)
            </div>
            <div className="tc-backdrop-grid">
              {BACKDROP_LIST.map((bg) => (
                <button
                  key={bg.id}
                  id={`backdrop-card-${bg.id}`}
                  className={`tc-backdrop-card ${activeBackdrop === bg.id ? 'active' : ''}`}
                  onClick={() => onSelectBackdrop(bg.id)}
                >
                  <div className="tc-backdrop-swatch" style={{ background: bg.previewCss }} />
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 11.5 }}>{bg.label}</div>
                    <div style={{ fontSize: 10, color: 'var(--text-secondary)', marginTop: 2 }}>{bg.subtitle}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* 4. Optional NPC Spawning (Default OFF) */}
          <div className="tc-npc-box">
            <div className="tc-row-between" style={{ marginBottom: 8 }}>
              <div>
                <div className="tc-section-title" style={{ marginBottom: 2 }}>
                  Optional NPCs / Rigs (Default: None — {activeRigsCount} currently active)
                </div>
                <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>
                  Maps start with 0 NPCs unless you enable them here. Changes can be applied immediately without wiping your canvas.
                </div>
              </div>
              <div className="tc-controls-row">
                <button
                  id="btn-apply-npcs"
                  className="tc-btn primary"
                  onClick={() => onUpdateNpcConfig(npcConfig, true)}
                >
                  Apply to Canvas
                </button>
                <button
                  id="btn-clear-npcs"
                  className="tc-btn danger"
                  onClick={onRemoveAllNpcs}
                >
                  <Trash2 size={12} /> Clear NPCs
                </button>
              </div>
            </div>

            <div className="tc-npc-toggles">
              <label className={`tc-npc-pill ${npcConfig.kaya ? 'checked' : ''}`}>
                <input
                  id="chk-npc-kaya"
                  type="checkbox"
                  checked={npcConfig.kaya}
                  onChange={(e) => onUpdateNpcConfig({ ...npcConfig, kaya: e.target.checked }, true)}
                />
                <User size={13} /> Dr. Kaya (Field Engineer)
              </label>

              <label className={`tc-npc-pill ${npcConfig.crawler ? 'checked' : ''}`}>
                <input
                  id="chk-npc-crawler"
                  type="checkbox"
                  checked={npcConfig.crawler}
                  onChange={(e) => onUpdateNpcConfig({ ...npcConfig, crawler: e.target.checked }, true)}
                />
                <Bot size={13} /> Survey Crawler Mk.II
              </label>

              <label className={`tc-npc-pill ${npcConfig.drone ? 'checked' : ''}`}>
                <input
                  id="chk-npc-drone"
                  type="checkbox"
                  checked={npcConfig.drone}
                  onChange={(e) => onUpdateNpcConfig({ ...npcConfig, drone: e.target.checked }, true)}
                />
                <Zap size={13} /> Arc-Maintenance Drone
              </label>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
