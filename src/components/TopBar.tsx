import React from 'react';
import {
  Play,
  Pause,
  SkipForward,
  RotateCcw,
  Trash2,
  Hammer,
  Bot,
  FlaskConical,
  Sun,
  Images,
  Layers,
  UserCheck,
  Map as MapIcon,
} from 'lucide-react';
import { PRESET_LIST, PresetId } from '../engine/sim/Presets';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../engine/sim/WorldGrid';
import { ViewMode } from '../engine/render/WebGL2Renderer';

export type StudioTab = 'sandbox' | 'asset-forge' | 'rig-motion' | 'element-lab' | 'lighting-lab';

interface TopBarProps {
  activeTab: StudioTab;
  onTabChange: (tab: StudioTab) => void;
  paused: boolean;
  onTogglePause: () => void;
  onStepOnce: () => void;
  speed: number;
  onSpeedChange: (speed: number) => void;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  presetId: PresetId;
  onOpenWorldSetup: () => void;
  onResetPreset: () => void;
  onClearWorld: () => void;
  onOpenGallery: () => void;
  controlKaya: boolean;
  onToggleControlKaya: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onTabChange,
  paused,
  onTogglePause,
  onStepOnce,
  speed,
  onSpeedChange,
  viewMode,
  onViewModeChange,
  presetId,
  onOpenWorldSetup,
  onResetPreset,
  onClearWorld,
  onOpenGallery,
  controlKaya,
  onToggleControlKaya,
}) => {
  const activePreset = PRESET_LIST.find((p) => p.id === presetId);
  return (
    <header className="tc-topbar">
      <div className="tc-brand">
        <div className="tc-brand-mark">TC</div>
        <div>
          <h1>Terra Crucible</h1>
          <div className="tc-brand-sub">
            {WORLD_WIDTH}×{WORLD_HEIGHT} · RADIANCE CASCADES GI
          </div>
        </div>
      </div>

      <nav className="tc-tab-group" aria-label="Workspace modes">
        <button
          id="tab-sandbox"
          className={`tc-tab-btn ${activeTab === 'sandbox' ? 'active' : ''}`}
          onClick={() => onTabChange('sandbox')}
        >
          <Layers size={13} /> Sandbox
        </button>
        <button
          id="tab-asset-forge"
          className={`tc-tab-btn ${activeTab === 'asset-forge' ? 'active' : ''}`}
          onClick={() => onTabChange('asset-forge')}
        >
          <Hammer size={13} /> Asset Forge
        </button>
        <button
          id="tab-rig-motion"
          className={`tc-tab-btn ${activeTab === 'rig-motion' ? 'active' : ''}`}
          onClick={() => onTabChange('rig-motion')}
        >
          <Bot size={13} /> Rig &amp; Motion
        </button>
        <button
          id="tab-element-lab"
          className={`tc-tab-btn ${activeTab === 'element-lab' ? 'active' : ''}`}
          onClick={() => onTabChange('element-lab')}
        >
          <FlaskConical size={13} /> Element Lab
        </button>
        <button
          id="tab-lighting-lab"
          className={`tc-tab-btn ${activeTab === 'lighting-lab' ? 'active' : ''}`}
          onClick={() => onTabChange('lighting-lab')}
        >
          <Sun size={13} /> Lighting Lab
        </button>
      </nav>

      <div className="tc-controls-row">
        <button
          id="btn-play-pause"
          className={`tc-btn ${paused ? 'primary' : ''}`}
          onClick={onTogglePause}
          title="Play / Pause (Space)"
        >
          {paused ? <Play size={13} /> : <Pause size={13} />}
          {paused ? 'Play' : 'Pause'}
        </button>
        <button id="btn-step" className="tc-btn" onClick={onStepOnce} title="Step 1 Tick">
          <SkipForward size={13} />
        </button>
        <select
          id="select-speed"
          className="tc-select"
          value={speed}
          onChange={(e) => onSpeedChange(Number(e.target.value))}
          title="Simulation Speed"
        >
          <option value={1}>1x</option>
          <option value={2}>2x</option>
          <option value={3}>3x</option>
        </select>

        <select
          id="select-view-mode"
          className="tc-select"
          value={viewMode}
          onChange={(e) => onViewModeChange(e.target.value as ViewMode)}
          title="Renderer Diagnostic View"
        >
          <option value="lit">Lit · Radiance GI</option>
          <option value="gi">GI Lightmap Only</option>
          <option value="sdf">JFA Distance SDF</option>
          <option value="thermal">FLIR Thermal IR</option>
          <option value="pressure">Pressure &amp; Wind</option>
          <option value="electric">Electrical Charge</option>
          <option value="unlit">Flat Albedo</option>
        </select>

        <button
          id="btn-world-setup"
          className="tc-btn"
          onClick={onOpenWorldSetup}
          title={`Current Map: ${activePreset?.name ?? presetId} — Choose Maps, Backdrops & NPCs`}
        >
          <MapIcon size={13} /> Maps &amp; BG
        </button>

        <button id="btn-reset-preset" className="tc-btn" onClick={onResetPreset} title="Reload Map">
          <RotateCcw size={13} />
        </button>
        <button id="btn-clear-world" className="tc-btn danger" onClick={onClearWorld} title="Clear Canvas">
          <Trash2 size={13} />
        </button>

        <button
          id="btn-control-kaya"
          className={`tc-btn ${controlKaya ? 'primary' : ''}`}
          onClick={onToggleControlKaya}
          title="Play as Dr. Kaya (WASD/Arrows + F or Shift+Click spray)"
        >
          <UserCheck size={13} /> {controlKaya ? 'Kaya: Player' : 'Play Kaya'}
        </button>

        <button id="btn-ref-gallery" className="tc-btn" onClick={onOpenGallery}>
          <Images size={13} /> References
        </button>
      </div>
    </header>
  );
};
