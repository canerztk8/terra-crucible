import React, { useEffect, useState } from 'react';
import { Plus, Save } from 'lucide-react';
import { ElementRegistry } from '../../engine/elements/registry';
import { ElementCategory, ElementState } from '../../engine/elements/types';

interface ElementLabPanelProps {
  registry: ElementRegistry;
  selectedId: number;
  onRegistryUpdated: (newSelectedId?: number) => void;
  onClose: () => void;
}

export const ElementLabPanel: React.FC<ElementLabPanelProps> = ({
  registry,
  selectedId,
  onRegistryUpdated,
  onClose,
}) => {
  const el = registry.get(selectedId);
  const reactions = registry.getReactionsForElement(el.key);

  const [density, setDensity] = useState(el.density);
  const [meltPoint, setMeltPoint] = useState(el.thermal.meltPoint ?? 1500);
  const [boilPoint, setBoilPoint] = useState(el.thermal.boilPoint ?? 2500);
  const [cond, setCond] = useState(el.thermal.conductivity);
  const [emitR, setEmitR] = useState(el.optical.emission[0]);
  const [emitG, setEmitG] = useState(el.optical.emission[1]);
  const [emitB, setEmitB] = useState(el.optical.emission[2]);
  const [colorHex, setColorHex] = useState(el.colors[0] ?? '#808080');
  const [status, setStatus] = useState('');

  // Custom element builder state
  const [newName, setNewName] = useState('Phosphor Gel');
  const [newFormula, setNewFormula] = useState('P-Gel');
  const [newCategory, setNewCategory] = useState<ElementCategory>('chemicals');
  const [newState, setNewState] = useState<ElementState>('liquid');
  const [newDensity, setNewDensity] = useState(1120);
  const [newColor, setNewColor] = useState('#e8a848');
  const [newEmit, setNewEmit] = useState(1.2);

  useEffect(() => {
    setDensity(el.density);
    setMeltPoint(el.thermal.meltPoint ?? 1500);
    setBoilPoint(el.thermal.boilPoint ?? 2500);
    setCond(el.thermal.conductivity);
    setEmitR(el.optical.emission[0]);
    setEmitG(el.optical.emission[1]);
    setEmitB(el.optical.emission[2]);
    setColorHex(el.colors[0] ?? '#808080');
    setStatus('');
  }, [selectedId, el.key]);

  const applyEdits = () => {
    registry.updateElement(el.id, {
      density,
      colors: [colorHex, el.colors[1] ?? colorHex, el.colors[2] ?? colorHex],
      thermal: {
        ...el.thermal,
        conductivity: cond,
        meltPoint: el.thermal.meltPoint !== undefined ? meltPoint : undefined,
        boilPoint: el.thermal.boilPoint !== undefined ? boilPoint : undefined,
      },
      optical: {
        ...el.optical,
        emission: [emitR, emitG, emitB],
      },
    });
    onRegistryUpdated();
    setStatus(`Updated ${el.name} & recompiled physical tables.`);
  };

  const createCustomElement = () => {
    const key = newName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || `custom_${Date.now()}`;

    const created = registry.registerElement({
      key,
      name: newName.trim() || 'Custom Matter',
      formula: newFormula.trim() || 'X',
      category: newCategory,
      state: newState,
      colors: [newColor, newColor, newColor],
      density: newDensity,
      viscosity: newState === 'liquid' ? 0.25 : 0.6,
      dispersion: newState === 'liquid' ? 4 : newState === 'gas' ? 5 : 1,
      repose: 0.5,
      thermal: {
        conductivity: 0.4,
        specificHeat: 1.0,
        flammability: 0.3,
        burnTemp: 850,
        burnRate: 0.05,
        burnInto: 'fire',
      },
      electrical: { conductivity: 0.2, resistance: 0.7 },
      mechanical: { hardness: 3, blastResistance: 2, porosity: 0.2, corrodible: 0.4 },
      optical: {
        opacity: newState === 'gas' ? 0.35 : 0.95,
        emission: [newEmit, newEmit * 0.65, newEmit * 0.2],
        metallic: 0.1,
        roughness: 0.5,
        blackbody: true,
      },
      tags: ['custom', newState],
      description: 'User-authored custom physical substance.',
    });
    onRegistryUpdated(created.id);
    setStatus(`Registered "${created.name}" (ID ${created.id}) and selected for painting!`);
  };

  return (
    <aside className="tc-studio-drawer" id="panel-element-lab">
      <div className="tc-studio-header">
        <h2>Element &amp; Reaction Lab</h2>
        <button className="tc-btn" onClick={onClose}>Close</button>
      </div>

      <div className="tc-studio-body">
        <div className="tc-section">
          <div className="tc-row-between">
            <span className="tc-section-title">{el.name} ({el.formula})</span>
            <span className="tc-tag">{el.state.toUpperCase()}</span>
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{el.description}</div>

          <div className="tc-row-between">
            <span className="tc-mono-label">Color</span>
            <input type="color" value={colorHex} onChange={(e) => setColorHex(e.target.value)} />
          </div>

          <div className="tc-slider-row">
            <div className="tc-row-between">
              <span className="tc-mono-label">Density</span>
              <span className="tc-mono-label">{density} kg/m³</span>
            </div>
            <input
              type="range"
              min={0.1}
              max={20000}
              step={10}
              value={density}
              onChange={(e) => setDensity(Number(e.target.value))}
            />
          </div>

          <div className="tc-slider-row">
            <div className="tc-row-between">
              <span className="tc-mono-label">Thermal Conductivity</span>
              <span className="tc-mono-label">{cond.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0.01}
              max={1}
              step={0.01}
              value={cond}
              onChange={(e) => setCond(Number(e.target.value))}
            />
          </div>

          {el.thermal.meltPoint !== undefined && (
            <div className="tc-slider-row">
              <div className="tc-row-between">
                <span className="tc-mono-label">Melt Point</span>
                <span className="tc-mono-label">{meltPoint} °C</span>
              </div>
              <input
                type="range"
                min={-100}
                max={3500}
                value={meltPoint}
                onChange={(e) => setMeltPoint(Number(e.target.value))}
              />
            </div>
          )}

          {el.thermal.boilPoint !== undefined && (
            <div className="tc-slider-row">
              <div className="tc-row-between">
                <span className="tc-mono-label">Boil Point</span>
                <span className="tc-mono-label">{boilPoint} °C</span>
              </div>
              <input
                type="range"
                min={-200}
                max={3500}
                value={boilPoint}
                onChange={(e) => setBoilPoint(Number(e.target.value))}
              />
            </div>
          )}

          <div className="tc-slider-row">
            <div className="tc-row-between">
              <span className="tc-mono-label">HDR GI Emission (R / G / B)</span>
              <span className="tc-mono-label">
                {emitR.toFixed(1)} / {emitG.toFixed(1)} / {emitB.toFixed(1)}
              </span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
              <input type="range" min={0} max={3.5} step={0.1} value={emitR} onChange={(e) => setEmitR(Number(e.target.value))} />
              <input type="range" min={0} max={3.5} step={0.1} value={emitG} onChange={(e) => setEmitG(Number(e.target.value))} />
              <input type="range" min={0} max={3.5} step={0.1} value={emitB} onChange={(e) => setEmitB(Number(e.target.value))} />
            </div>
          </div>

          <button className="tc-btn primary" style={{ justifyContent: 'center' }} onClick={applyEdits}>
            <Save size={13} /> Apply Live Changes
          </button>
          {status && <div className="tc-mono-label" style={{ color: 'var(--accent-brass)' }}>{status}</div>}
        </div>

        <div className="tc-section">
          <div className="tc-section-title">Compiled Chemical Reactions ({reactions.length})</div>
          {reactions.length === 0 ? (
            <div className="tc-mono-label">Phase-only or thermally inert substance.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, maxHeight: 150, overflowY: 'auto' }}>
              {reactions.map((r, i) => (
                <div
                  key={i}
                  style={{
                    fontSize: 10.5,
                    fontFamily: 'var(--font-mono)',
                    padding: '4px 6px',
                    background: 'var(--bg-basalt)',
                    borderRadius: 3,
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  {r.label ?? `${r.a} + ${r.b} → ${r.outA ?? r.a} + ${r.outB ?? r.b}`}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="tc-section">
          <div className="tc-section-title">Author New Element</div>
          <input className="tc-input" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Element Name" />
          <div className="tc-controls-row">
            <input className="tc-input" value={newFormula} onChange={(e) => setNewFormula(e.target.value)} placeholder="Formula" />
            <input type="color" value={newColor} onChange={(e) => setNewColor(e.target.value)} />
          </div>
          <div className="tc-controls-row">
            <select className="tc-select" style={{ flex: 1 }} value={newCategory} onChange={(e) => setNewCategory(e.target.value as ElementCategory)}>
              <option value="geology">Geology</option>
              <option value="fluids">Fluids</option>
              <option value="metals">Metals</option>
              <option value="gases">Gases</option>
              <option value="organics">Organics</option>
              <option value="chemicals">Chemicals</option>
              <option value="electronics">Electronics</option>
            </select>
            <select className="tc-select" style={{ flex: 1 }} value={newState} onChange={(e) => setNewState(e.target.value as ElementState)}>
              <option value="solid">Solid</option>
              <option value="powder">Powder</option>
              <option value="liquid">Liquid</option>
              <option value="gas">Gas</option>
            </select>
          </div>
          <div className="tc-slider-row">
            <div className="tc-row-between">
              <span className="tc-mono-label">Density: {newDensity} kg/m³</span>
              <span className="tc-mono-label">Glow: {newEmit.toFixed(1)}</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <input type="range" min={0.5} max={8000} value={newDensity} onChange={(e) => setNewDensity(Number(e.target.value))} />
              <input type="range" min={0} max={3.0} step={0.1} value={newEmit} onChange={(e) => setNewEmit(Number(e.target.value))} />
            </div>
          </div>
          <button id="btn-create-element" className="tc-btn" style={{ justifyContent: 'center' }} onClick={createCustomElement}>
            <Plus size={13} /> Register &amp; Select Element
          </button>
        </div>

        <div className="tc-section">
          <div className="tc-section-title">Custom Element ModPack (JSON)</div>
          <div className="tc-controls-row" style={{ gap: 6 }}>
            <button
              id="btn-export-modpack"
              className="tc-btn"
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => {
                const pack = registry.exportModPack('terra-custom-pack');
                const json = JSON.stringify(pack, null, 2);
                setStatus(`Exported ModPack with ${pack.elements.length} custom elements.`);
                const ta = document.getElementById('modpack-json-box') as HTMLTextAreaElement | null;
                if (ta) ta.value = json;
              }}
            >
              Export ModPack
            </button>
            <button
              id="btn-import-modpack"
              className="tc-btn primary"
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => {
                const ta = document.getElementById('modpack-json-box') as HTMLTextAreaElement | null;
                if (!ta || !ta.value.trim()) return;
                try {
                  const parsed = JSON.parse(ta.value);
                  const res = registry.importModPack(parsed);
                  onRegistryUpdated();
                  setStatus(`Imported ${res.addedElements} elements, ${res.addedReactions} reactions from ModPack JSON!`);
                } catch (err) {
                  setStatus(err instanceof Error ? err.message : 'Invalid ModPack JSON');
                }
              }}
            >
              Import ModPack
            </button>
          </div>
          <textarea
            id="modpack-json-box"
            className="tc-input"
            rows={3}
            placeholder="Paste ModPack JSON or click Export..."
            style={{ fontFamily: 'var(--font-mono)', fontSize: 10, resize: 'vertical' }}
          />
        </div>
      </div>
    </aside>
  );
};
