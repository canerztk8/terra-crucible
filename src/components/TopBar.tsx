import React from 'react';
import {
  Activity,
  Bot,
  FlaskConical,
  Hammer,
  Images,
  Layers,
  Map as MapIcon,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  Save,
  SkipForward,
  Sun,
  Trash2,
  Undo2,
  UserCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { PRESET_LIST, PresetId } from '../engine/sim/Presets';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../engine/sim/WorldGrid';
import { ViewMode } from '../engine/render/WebGL2Renderer';

export type StudioTab =
  | 'sandbox'
  | 'asset-forge'
  | 'rig-motion'
  | 'element-lab'
  | 'lighting-lab'
  | 'instruments';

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
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onOpenWorldSetup: () => void;
  onOpenWorldIO: () => void;
  onResetPreset: () => void;
  onClearWorld: () => void;
  onOpenGallery: () => void;
  controlKaya: boolean;
  onToggleControlKaya: () => void;
  audioMuted: boolean;
  onToggleAudio: () => void;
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
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onOpenWorldSetup,
  onOpenWorldIO,
  onResetPreset,
  onClearWorld,
  onOpenGallery,
  controlKaya,
  onToggleControlKaya,
  audioMuted,
  onToggleAudio,
}) => {
  const activePreset = PRESET_LIST.find((p) => p.id === presetId);
  return (
    <header className="tc-topbar">
      <div className="tc-brand">
        <div className="tc-brand-mark">TC</div>
        <div>
          <h1>Terra Crucible</h1>
          <div className="tc-brand-sub">
            {WORLD_WIDTH}×{WORLD_HEIGHT} · RADIANCE GI
          </div>
        </div>
      </div>

      <nav className="tc-tab-group" aria-label="Workspace modes">
        <button
          id="tab-sandbox"
          className={`tc-tab-btn ${activeTab === 'sandbox' ? 'active' : ''}`}
          onClick={() => onTabChange('sandbox')}
        >
          <Layers size={12} /> Sandbox
        </button>
        <button
          id="tab-asset-forge"
          className={`tc-tab-btn ${activeTab === 'asset-forge' ? 'active' : ''}`}
          onClick={() => onTabChange('asset-forge')}
        >
          <Hammer size={12} /> Forge
        </button>
        <button
          id="tab-rig-motion"
          className={`tc-tab-btn ${activeTab === 'rig-motion' ? 'active' : ''}`}
          onClick={() => onTabChange('rig-motion')}
        >
          <Bot size={12} /> Rigs
        </button>
        <button
          id="tab-element-lab"
          className={`tc-tab-btn ${activeTab === 'element-lab' ? 'active' : ''}`}
          onClick={() => onTabChange('element-lab')}
        >
          <FlaskConical size={12} /> Elements
        </button>
        <button
          id="tab-lighting-lab"
          className={`tc-tab-btn ${activeTab === 'lighting-lab' ? 'active' : ''}`}
          onClick={() => onTabChange('lighting-lab')}
        >
          <Sun size={12} /> Light
        </button>
        <button
          id="tab-instruments"
          className={`tc-tab-btn ${activeTab === 'instruments' ? 'active' : ''}`}
          onClick={() => onTabChange('instruments')}
          title="Lab Instruments, Oscilloscope, Rover & Quakes"
        >
          <Activity size={12} /> Lab
        </button>
      </nav>

      <div className="tc-controls-row">
        <button
          id="btn-play-pause"
          className={`tc-btn ${paused ? 'primary' : ''}`}
          onClick={onTogglePause}
          title="Play / Pause (Space)"
          aria-label="Play / Pause"
        >
          {paused ? <Play size={12} /> : <Pause size={12} />}
        </button>
        <button id="btn-step" className="tc-btn" onClick={onStepOnce} title="Step 1 Tick">
          <SkipForward size={12} />
        </button>
        <select
          id="select-speed"
          className="tc-select"
          value={speed}
          onChange={(e) => onSpeedChange(Number(e.target.value))}
          title="Simulation Time Scale (Slow-Mo to 3x)"
        >
          <option value={0.1}>0.1x</option>
          <option value={0.25}>0.25x</option>
          <option value={0.5}>0.5x</option>
          <option value={1}>1x</option>
          <option value={2}>2x</option>
          <option value={3}>3x</option>
        </select>

        <button
          id="btn-undo"
          className="tc-btn"
          disabled={!canUndo}
          onClick={onUndo}
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
        >
          <Undo2 size={12} />
        </button>
        <button
          id="btn-redo"
          className="tc-btn"
          disabled={!canRedo}
          onClick={onRedo}
          title="Redo (Ctrl+Y)"
          aria-label="Redo"
        >
          <Redo2 size={12} />
        </button>

        <select
          id="select-view-mode"
          className="tc-select"
          value={viewMode}
          onChange={(e) => onViewModeChange(e.target.value as ViewMode)}
          title="Renderer Diagnostic View"
        >
          <option value="lit">Lit · GI</option>
          <option value="gi">GI Only</option>
          <option value="sdf">JFA SDF</option>
          <option value="thermal">FLIR IR</option>
          <option value="pressure">Pressure</option>
          <option value="electric">Charge</option>
          <option value="uv">UV Fluorescence</option>
          <option value="xray">X-Ray Density</option>
          <option value="unlit">Albedo</option>
        </select>

        <button
          id="btn-world-setup"
          className="tc-btn"
          onClick={onOpenWorldSetup}
          title={`Current Map: ${activePreset?.name ?? presetId} — Maps, Backdrops & NPCs`}
        >
          <MapIcon size={12} /> Maps
        </button>
        <button
          id="btn-world-io"
          className="tc-btn"
          onClick={onOpenWorldIO}
          title="Blueprints & Save/Load (.tcworld.json)"
        >
          <Save size={12} /> Save/BP
        </button>

        <button id="btn-reset-preset" className="tc-btn" onClick={onResetPreset} title="Reload Map">
          <RotateCcw size={12} />
        </button>
        <button id="btn-clear-world" className="tc-btn danger" onClick={onClearWorld} title="Clear Canvas">
          <Trash2 size={12} />
        </button>

        <button
          id="btn-audio"
          className={`tc-btn ${!audioMuted ? 'primary' : ''}`}
          onClick={onToggleAudio}
          title={audioMuted ? 'Unmute Procedural Audio' : 'Mute Audio'}
          aria-label="Toggle Sound"
        >
          {audioMuted ? <VolumeX size={12} /> : <Volume2 size={12} />}
        </button>

        <button
          id="btn-control-kaya"
          className={`tc-btn ${controlKaya ? 'primary' : ''}`}
          onClick={onToggleControlKaya}
          title="Play as Dr. Kaya (WASD/Arrows + F or Shift+Click spray)"
        >
          <UserCheck size={12} /> Kaya
        </button>

        <button id="btn-ref-gallery" className="tc-btn" onClick={onOpenGallery} title="Reference Gallery">
          <Images size={12} /> Refs
        </button>
      </div>
    </header>
  );
};
