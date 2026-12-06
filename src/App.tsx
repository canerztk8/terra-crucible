import React, { useEffect, useMemo, useRef, useState } from 'react';
import { defaultRegistry } from './engine/elements/registry';
import { SimulationEngine } from './engine/sim/SimulationEngine';
import { SymmetryMode } from './engine/sim/WorldGrid';
import {
  DEFAULT_NPC_CONFIG,
  NpcSpawnConfig,
  PresetId,
  applyNpcConfig,
  loadPreset,
} from './engine/sim/Presets';
import {
  BackdropId,
  DEFAULT_LIGHTING,
  LightingSettings,
  ViewMode,
} from './engine/render/WebGL2Renderer';
import { StudioTab, TopBar } from './components/TopBar';
import { BrushShape, BrushTool, ElementPalette } from './components/ElementPalette';
import { TelemetryData, TelemetryHUD } from './components/TelemetryHUD';
import { SandboxViewport } from './components/SandboxViewport';
import { AssetForgePanel } from './components/studio/AssetForgePanel';
import { RigMotionPanel } from './components/studio/RigMotionPanel';
import { ElementLabPanel } from './components/studio/ElementLabPanel';
import { LightingLabPanel } from './components/studio/LightingLabPanel';
import { InstrumentsPanel } from './components/studio/InstrumentsPanel';
import { ReferenceGalleryModal } from './components/studio/ReferenceGalleryModal';
import { WorldSetupModal } from './components/WorldSetupModal';
import { WorldIOModal } from './components/WorldIOModal';

export const App: React.FC = () => {
  const sim = useMemo(() => new SimulationEngine(defaultRegistry), []);
  const searchRef = useRef<HTMLInputElement | null>(null);

  const [activeTab, setActiveTab] = useState<StudioTab>('sandbox');
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [viewMode, setViewMode] = useState<ViewMode>('lit');
  const [presetId, setPresetId] = useState<PresetId>('alpine_dam');
  const [npcConfig, setNpcConfig] = useState<NpcSpawnConfig>({ ...DEFAULT_NPC_CONFIG });
  const [lighting, setLighting] = useState<LightingSettings>({ ...DEFAULT_LIGHTING });

  const [selectedId, setSelectedId] = useState<number>(() => defaultRegistry.getId('sand'));
  const [registryVersion, setRegistryVersion] = useState(0);
  const [tool, setTool] = useState<BrushTool>('paint');
  const [brushSize, setBrushSize] = useState(6);
  const [brushShape, setBrushShape] = useState<BrushShape>('circle');
  const [replaceMode, setReplaceMode] = useState(false);
  const [symmetry, setSymmetry] = useState<SymmetryMode>('none');
  const [sectorCoord, setSectorCoord] = useState<[number, number]>([0, 0]);
  const [audioMuted, setAudioMuted] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const [usesFloatGI, setUsesFloatGI] = useState(true);
  const [rendererError, setRendererError] = useState<string | null>(null);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [worldSetupOpen, setWorldSetupOpen] = useState(false);
  const [worldIOOpen, setWorldIOOpen] = useState(false);
  const [historyVersion, setHistoryVersion] = useState(0);
  const [forgeInitialRef, setForgeInitialRef] = useState<string | null>(null);
  const [refOverlayUrl, setRefOverlayUrl] = useState<string | null>(null);
  const [refOverlayOpacity, setRefOverlayOpacity] = useState(0);
  const [controlKaya, setControlKaya] = useState(false);
  void historyVersion;

  const [telemetry, setTelemetry] = useState<TelemetryData>({
    x: 0,
    y: 0,
    inBounds: false,
    element: null,
    temp: 20,
    pressure: 0,
    charge: 0,
    rigidId: 0,
    fps: 60,
    activeChunks: 0,
    activeParticles: 0,
    rigidBodies: 0,
    rigsCount: 0,
  });

  // Load default Alpine Watershed diorama on boot with 0 NPCs unless enabled
  useEffect(() => {
    const meta = loadPreset(sim, 'alpine_dam', DEFAULT_NPC_CONFIG);
    setControlKaya(false);
    setLighting((prev) => ({
      ...prev,
      sunAngle: meta.sunAngle,
      skyIntensity: meta.skyIntensity,
      ambientFloor: meta.ambientFloor,
      shadowDepth: meta.shadowDepth ?? DEFAULT_LIGHTING.shadowDepth,
      backdrop: meta.backdrop,
      bounceStrength: meta.bounceStrength ?? DEFAULT_LIGHTING.bounceStrength,
      bloomIntensity: meta.bloomIntensity ?? DEFAULT_LIGHTING.bloomIntensity,
    }));
  }, [sim]);

  useEffect(() => {
    sim.sunlightFactor = lighting.skyIntensity;
  }, [sim, lighting.skyIntensity]);

  // Global keyboard shortcuts + playable Dr. Kaya controls (WASD/Arrows + F spray)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          if (sim.history.redo(sim.grid, sim.ambientTemp)) setHistoryVersion((v) => v + 1);
        } else {
          if (sim.history.undo(sim.grid, sim.ambientTemp)) setHistoryVersion((v) => v + 1);
        }
        return;
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        if (sim.history.redo(sim.grid, sim.ambientTemp)) setHistoryVersion((v) => v + 1);
        return;
      }

      if (e.key === ' ') {
        e.preventDefault();
        setPaused((p) => !p);
      } else if (e.key === '[') {
        setBrushSize((s) => Math.max(1, s - 1));
      } else if (e.key === ']') {
        setBrushSize((s) => Math.min(36, s + 1));
      } else if (e.key === '/' || e.key === 'e' || e.key === 'E') {
        e.preventDefault();
        setDockCollapsed(false);
        setTimeout(() => searchRef.current?.focus(), 0);
      } else if (controlKaya) {
        const k = e.key.toLowerCase();
        if (k === 'a' || e.key === 'ArrowLeft') sim.rigs.controls.left = true;
        else if (k === 'd' || e.key === 'ArrowRight') sim.rigs.controls.right = true;
        else if (k === 'w' || e.key === 'ArrowUp') sim.rigs.controls.jump = true;
        else if (k === 'f') sim.rigs.sprayMaterialAtAim(sim.grid, selectedId);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'a' || e.key === 'ArrowLeft') sim.rigs.controls.left = false;
      else if (k === 'd' || e.key === 'ArrowRight') sim.rigs.controls.right = false;
      else if (k === 'w' || e.key === 'ArrowUp') sim.rigs.controls.jump = false;
    };
    const onShiftSpray = (e: PointerEvent) => {
      if (controlKaya && e.shiftKey && e.target instanceof HTMLCanvasElement) {
        sim.rigs.sprayMaterialAtAim(sim.grid, selectedId, 6);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('pointerdown', onShiftSpray);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointerdown', onShiftSpray);
    };
  }, [controlKaya, sim, selectedId]);

  const handleUndo = () => {
    if (sim.history.undo(sim.grid, sim.ambientTemp)) {
      setHistoryVersion((v) => v + 1);
    }
  };

  const handleRedo = () => {
    if (sim.history.redo(sim.grid, sim.ambientTemp)) {
      setHistoryVersion((v) => v + 1);
    }
  };

  const handleSwitchSector = (sx: number, sy: number) => {
    sim.streaming.switchSector(sim, sx, sy);
    sim.history.clear();
    setSectorCoord([sim.streaming.currentSx, sim.streaming.currentSy]);
    setHistoryVersion((v) => v + 1);
  };

  const handleToggleControlKaya = () => {
    const next = !controlKaya;
    setControlKaya(next);
    let kaya = sim.rigs.entities.find((ent) => ent.archetype === 'kaya');
    if (!kaya && next) {
      kaya = sim.rigs.spawnEntity('kaya', 140, 210, false);
    }
    if (kaya) {
      kaya.autonomous = !next;
    }
    if (!next) {
      sim.rigs.controls.left = false;
      sim.rigs.controls.right = false;
      sim.rigs.controls.jump = false;
    }
  };

  const handleSelectPreset = (id: PresetId, customNpcs?: NpcSpawnConfig) => {
    const activeNpcs = customNpcs ?? npcConfig;
    setPresetId(id);
    setControlKaya(false);
    sim.streaming.reset();
    sim.history.clear();
    setSectorCoord([0, 0]);
    setHistoryVersion((v) => v + 1);
    const meta = loadPreset(sim, id, activeNpcs);
    setLighting((prev) => ({
      ...prev,
      sunAngle: meta.sunAngle,
      skyIntensity: meta.skyIntensity,
      ambientFloor: meta.ambientFloor,
      shadowDepth: meta.shadowDepth ?? DEFAULT_LIGHTING.shadowDepth,
      backdrop: meta.backdrop,
      bounceStrength: meta.bounceStrength ?? DEFAULT_LIGHTING.bounceStrength,
      bloomIntensity: meta.bloomIntensity ?? DEFAULT_LIGHTING.bloomIntensity,
    }));
  };

  const handleUpdateNpcConfig = (next: NpcSpawnConfig, applyLive = true) => {
    setNpcConfig(next);
    if (applyLive) {
      applyNpcConfig(sim, presetId, next);
      if (!next.kaya) setControlKaya(false);
    }
  };

  const handleRemoveAllNpcs = () => {
    const off: NpcSpawnConfig = { kaya: false, crawler: false, drone: false };
    setNpcConfig(off);
    setControlKaya(false);
    sim.rigs.clear(sim.grid);
  };

  const handleSelectBackdrop = (backdrop: BackdropId) => {
    setLighting((prev) => ({ ...prev, backdrop }));
  };

  const selectedElement = defaultRegistry.get(selectedId);

  return (
    <div className="tc-shell">
      <TopBar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        paused={paused}
        onTogglePause={() => setPaused((p) => !p)}
        onStepOnce={() => {
          setPaused(true);
          sim.step();
        }}
        speed={speed}
        onSpeedChange={setSpeed}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        presetId={presetId}
        canUndo={sim.history.canUndo}
        canRedo={sim.history.canRedo}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onOpenWorldSetup={() => setWorldSetupOpen(true)}
        onOpenWorldIO={() => setWorldIOOpen(true)}
        onResetPreset={() => handleSelectPreset(presetId)}
        onClearWorld={() => {
          sim.history.pushSnapshot(sim.grid, sim.ambientTemp);
          setControlKaya(false);
          sim.clearAll();
          setHistoryVersion((v) => v + 1);
        }}
        onOpenGallery={() => setGalleryOpen(true)}
        controlKaya={controlKaya}
        onToggleControlKaya={handleToggleControlKaya}
        audioMuted={audioMuted}
        onToggleAudio={() => setAudioMuted(sim.sound.toggleMute())}
      />

      <main className="tc-workspace">
        <ElementPalette
          registry={defaultRegistry}
          registryVersion={registryVersion}
          selectedId={selectedId}
          onSelectElement={setSelectedId}
          tool={tool}
          onToolChange={setTool}
          brushSize={brushSize}
          onBrushSizeChange={setBrushSize}
          brushShape={brushShape}
          onBrushShapeChange={setBrushShape}
          replaceMode={replaceMode}
          onReplaceModeChange={setReplaceMode}
          symmetry={symmetry}
          onSymmetryChange={setSymmetry}
          searchRef={searchRef}
          collapsed={dockCollapsed}
          onToggleCollapse={() => setDockCollapsed((c) => !c)}
        />

        <section className="tc-stage">
          {rendererError ? (
            <div style={{ padding: 24, maxWidth: 520, background: 'var(--bg-panel)', border: '1px solid var(--accent-crimson)', borderRadius: 6 }}>
              <h2 style={{ margin: '0 0 8px', color: '#f08980' }}>WebGL2 Initialization Error</h2>
              <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'var(--font-mono)', fontSize: 11 }}>{rendererError}</pre>
            </div>
          ) : (
            <SandboxViewport
              sim={sim}
              selectedId={selectedId}
              tool={tool}
              brushSize={brushSize}
              brushShape={brushShape}
              replaceMode={replaceMode}
              symmetry={symmetry}
              paused={paused}
              speed={speed}
              viewMode={viewMode}
              lighting={lighting}
              sectorCoord={sectorCoord}
              onSwitchSector={handleSwitchSector}
              onHistoryChange={() => setHistoryVersion((v) => v + 1)}
              controlKaya={controlKaya}
              refOverlayUrl={refOverlayUrl}
              refOverlayOpacity={refOverlayOpacity}
              onTelemetry={setTelemetry}
              onRendererReady={setUsesFloatGI}
              onRendererError={setRendererError}
            />
          )}

          <TelemetryHUD
            telemetry={telemetry}
            selectedElement={selectedElement}
            usesFloatGI={usesFloatGI}
          />
        </section>

        {activeTab === 'asset-forge' && (
          <AssetForgePanel
            sim={sim}
            selectedId={selectedId}
            initialRefPath={forgeInitialRef}
            onClose={() => setActiveTab('sandbox')}
          />
        )}

        {activeTab === 'rig-motion' && (
          <RigMotionPanel sim={sim} onClose={() => setActiveTab('sandbox')} />
        )}

        {activeTab === 'element-lab' && (
          <ElementLabPanel
            registry={defaultRegistry}
            selectedId={selectedId}
            onRegistryUpdated={(newId) => {
              setRegistryVersion((v) => v + 1);
              if (newId !== undefined) setSelectedId(newId);
            }}
            onClose={() => setActiveTab('sandbox')}
          />
        )}

        {activeTab === 'lighting-lab' && (
          <LightingLabPanel
            lighting={lighting}
            onChange={setLighting}
            refOverlayUrl={refOverlayUrl}
            refOverlayOpacity={refOverlayOpacity}
            onOverlayChange={(url, op) => {
              setRefOverlayUrl(url);
              setRefOverlayOpacity(op);
            }}
            onClose={() => setActiveTab('sandbox')}
          />
        )}

        {activeTab === 'instruments' && (
          <InstrumentsPanel
            sim={sim}
            sectorCoord={sectorCoord}
            onSelectElement={setSelectedId}
            onClose={() => setActiveTab('sandbox')}
          />
        )}
      </main>

      {worldSetupOpen && (
        <WorldSetupModal
          openPresetId={presetId}
          activeBackdrop={lighting.backdrop}
          npcConfig={npcConfig}
          activeRigsCount={telemetry.rigsCount}
          onSelectPreset={(id) => handleSelectPreset(id)}
          onSelectBackdrop={handleSelectBackdrop}
          onUpdateNpcConfig={handleUpdateNpcConfig}
          onRemoveAllNpcs={handleRemoveAllNpcs}
          onClose={() => setWorldSetupOpen(false)}
        />
      )}

      {worldIOOpen && (
        <WorldIOModal
          sim={sim}
          lighting={lighting}
          presetId={presetId}
          npcConfig={npcConfig}
          onRestoredWorld={(meta) => {
            if (meta.lighting) setLighting(meta.lighting);
            if (meta.presetId) setPresetId(meta.presetId);
            if (meta.npcConfig) setNpcConfig(meta.npcConfig);
          }}
          onHistoryChanged={() => setHistoryVersion((v) => v + 1)}
          onClose={() => setWorldIOOpen(false)}
        />
      )}

      {galleryOpen && (
        <ReferenceGalleryModal
          onClose={() => setGalleryOpen(false)}
          onSendToAssetForge={(path) => {
            setForgeInitialRef(path);
            setActiveTab('asset-forge');
          }}
          onCompareInLightingLab={(path) => {
            setRefOverlayUrl(path);
            setRefOverlayOpacity(0.35);
            setActiveTab('lighting-lab');
          }}
        />
      )}
    </div>
  );
};
