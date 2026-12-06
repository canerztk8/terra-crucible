import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { ElementRegistry } from '../engine/elements/registry';
import { CATEGORY_META, ElementCategory, ElementDef } from '../engine/elements/types';
import { StencilShape, SymmetryMode } from '../engine/sim/WorldGrid';
import {
  ElementIcon,
  getCategoryIconKey,
  getElementIconKey,
  getToolIconKey,
  liftColorForDarkUi,
} from './ElementIcon';

export type BrushTool =
  | 'paint'
  | 'line'
  | 'fill'
  | 'erase'
  | 'heat'
  | 'cool'
  | 'wind'
  | 'blast'
  | 'freeze'
  | 'pan';
export type BrushShape = StencilShape;

interface ElementPaletteProps {
  registry: ElementRegistry;
  registryVersion: number;
  selectedId: number;
  onSelectElement: (id: number) => void;
  tool: BrushTool;
  onToolChange: (tool: BrushTool) => void;
  brushSize: number;
  onBrushSizeChange: (size: number) => void;
  brushShape: BrushShape;
  onBrushShapeChange: (shape: BrushShape) => void;
  replaceMode: boolean;
  onReplaceModeChange: (val: boolean) => void;
  symmetry: SymmetryMode;
  onSymmetryChange: (sym: SymmetryMode) => void;
  searchRef: React.RefObject<HTMLInputElement>;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

const CATEGORIES: Array<ElementCategory | 'all'> = [
  'all',
  'geology',
  'fluids',
  'metals',
  'gases',
  'organics',
  'chemicals',
  'electronics',
];

const SYMMETRY_CYCLE: SymmetryMode[] = ['none', 'x', 'y', 'xy'];

export const ElementPalette: React.FC<ElementPaletteProps> = ({
  registry,
  registryVersion,
  selectedId,
  onSelectElement,
  tool,
  onToolChange,
  brushSize,
  onBrushSizeChange,
  brushShape,
  onBrushShapeChange,
  replaceMode,
  onReplaceModeChange,
  symmetry,
  onSymmetryChange,
  searchRef,
  collapsed = false,
  onToggleCollapse,
}) => {
  const [category, setCategory] = useState<ElementCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const [showLabels, setShowLabels] = useState(false);
  const [hoveredEl, setHoveredEl] = useState<ElementDef | null>(null);

  const filtered: ElementDef[] = useMemo(() => {
    void registryVersion;
    const base = registry.listByCategory(category);
    const q = query.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (el) =>
        el.name.toLowerCase().includes(q) ||
        el.key.toLowerCase().includes(q) ||
        el.formula.toLowerCase().includes(q) ||
        el.tags.some((t) => t.toLowerCase().includes(q))
    );
  }, [registry, registryVersion, category, query]);

  const activePreviewEl = hoveredEl ?? registry.get(selectedId);

  const tools: Array<{ id: BrushTool; label: string }> = [
    { id: 'paint', label: 'Paint Brush' },
    { id: 'line', label: 'Line Tool' },
    { id: 'fill', label: 'Flood Fill' },
    { id: 'erase', label: 'Erase to Air (Right Click)' },
    { id: 'heat', label: 'Thermal Heat Brush' },
    { id: 'cool', label: 'Cryo Cool Brush' },
    { id: 'wind', label: 'Pressure / Wind Impulse' },
    { id: 'blast', label: 'Detonate Charge' },
    { id: 'freeze', label: 'Freeze Time Stasis Zone' },
    { id: 'pan', label: 'Pan Camera (or Middle/Alt Drag)' },
  ];

  if (collapsed) {
    return (
      <button
        id="btn-toggle-dock"
        className="tc-dock-reopen"
        onClick={onToggleCollapse}
        title="Expand Element Palette"
      >
        <ChevronRight size={14} />
        <ElementIcon
          iconKey={getElementIconKey(activePreviewEl.key, activePreviewEl.category)}
          color={liftColorForDarkUi(activePreviewEl.colors[0] ?? '#d99b38')}
          size={16}
        />
      </button>
    );
  }

  return (
    <aside className="tc-palette-dock" id="element-palette-dock">
      <div className="tc-dock-header">
        <div className="tc-controls-row" style={{ gap: 4 }}>
          <div className="tc-search-box" style={{ flex: 1, minWidth: 0 }}>
            <Search size={12} color="#68717e" />
            <input
              id="element-search-input"
              ref={searchRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search (/, E)..."
            />
          </div>
          <button
            id="btn-toggle-labels"
            className={`tc-tool-mini ${showLabels ? 'active' : ''}`}
            style={{ width: 24, height: 24, padding: 0, display: 'grid', placeItems: 'center' }}
            onClick={() => setShowLabels((v) => !v)}
            title="Toggle Text Labels / Icon-Only Tiles"
          >
            Aa
          </button>
          {onToggleCollapse && (
            <button
              id="btn-toggle-dock"
              className="tc-tool-mini"
              style={{ width: 22, height: 24, padding: 0, display: 'grid', placeItems: 'center' }}
              onClick={onToggleCollapse}
              title="Collapse Dock for Fullscreen Play"
            >
              <ChevronLeft size={13} />
            </button>
          )}
        </div>

        <div className="tc-cat-pills icon-cats">
          {CATEGORIES.map((cat) => {
            const meta = cat === 'all' ? null : CATEGORY_META[cat];
            const label = meta ? meta.label : 'All Elements';
            return (
              <button
                key={cat}
                id={`cat-${cat}`}
                className={`tc-cat-pill icon-pill ${category === cat ? 'active' : ''}`}
                onClick={() => setCategory(cat)}
                title={label}
              >
                <ElementIcon
                  iconKey={getCategoryIconKey(cat)}
                  color={meta ? meta.color : '#d99b38'}
                  size={13}
                />
              </button>
            );
          })}
        </div>
      </div>

      <div
        className={`tc-element-grid ${showLabels ? 'with-labels' : 'icon-only'}`}
        id="element-palette-grid"
      >
        {filtered.map((el) => {
          const swatch = el.colors[0] ?? '#808080';
          const iconCol = liftColorForDarkUi(swatch);
          const iconKey = getElementIconKey(el.key, el.category);
          return (
            <button
              key={el.key}
              id={`el-btn-${el.key}`}
              className={`tc-el-btn ${showLabels ? '' : 'icon-tile'} ${selectedId === el.id ? 'selected' : ''}`}
              onClick={() => {
                onSelectElement(el.id);
                if (tool === 'erase' || tool === 'pan') onToolChange('paint');
              }}
              onMouseEnter={() => setHoveredEl(el)}
              onMouseLeave={() => setHoveredEl((prev) => (prev?.id === el.id ? null : prev))}
              title={`${el.name} (${el.formula}) — ${el.description}`}
              aria-label={el.name}
            >
              <span className="tc-el-icon-wrap">
                <ElementIcon iconKey={iconKey} color={iconCol} size={showLabels ? 16 : 20} />
              </span>
              {!showLabels && (
                <span className="tc-el-tint-bar" style={{ background: swatch }} />
              )}
              {showLabels && (
                <div className="tc-el-label">
                  <span className="tc-el-name">{el.name}</span>
                  <span className="tc-el-formula">{el.formula}</span>
                </div>
              )}
            </button>
          );
        })}
      </div>

      <div className="tc-hover-strip" title={activePreviewEl.description}>
        <ElementIcon
          iconKey={getElementIconKey(activePreviewEl.key, activePreviewEl.category)}
          color={liftColorForDarkUi(activePreviewEl.colors[0] ?? '#808080')}
          size={14}
        />
        <span className="tc-hover-name">{activePreviewEl.name}</span>
        <span className="tc-hover-formula">{activePreviewEl.formula}</span>
      </div>

      <div className="tc-brush-footer">
        <div className="tc-tool-strip icon-tools">
          {tools.map((t) => (
            <button
              key={t.id}
              id={`tool-${t.id}`}
              className={`tc-tool-mini ${tool === t.id ? 'active' : ''}`}
              onClick={() => onToolChange(t.id)}
              title={t.label}
              aria-label={t.label}
            >
              <ElementIcon iconKey={getToolIconKey(t.id)} size={14} />
            </button>
          ))}
        </div>

        <div className="tc-slider-row">
          <div className="tc-row-between">
            <span className="tc-mono-label">BRUSH</span>
            <span className="tc-mono-label">{brushSize} px</span>
          </div>
          <input
            id="brush-size-slider"
            type="range"
            min={1}
            max={36}
            value={brushSize}
            onChange={(e) => onBrushSizeChange(Number(e.target.value))}
          />
        </div>

        <div className="tc-row-between">
          <div className="tc-controls-row" style={{ gap: 2 }}>
            {(
              [
                ['circle', '●', 'Circle'],
                ['square', '■', 'Square'],
                ['ring', '◯', 'Hollow Ring'],
                ['triangle', '▲', 'Pyramid / Triangle'],
                ['box', '▢', 'Hollow Frame'],
              ] as Array<[BrushShape, string, string]>
            ).map(([sh, glyph, label]) => (
              <button
                key={sh}
                id={`shape-${sh}`}
                className={`tc-tool-mini ${brushShape === sh ? 'active' : ''}`}
                style={{ padding: '2px 5px', fontSize: 10 }}
                onClick={() => onBrushShapeChange(sh)}
                title={label}
              >
                {glyph}
              </button>
            ))}
          </div>
          <button
            id="btn-symmetry"
            className={`tc-tool-mini ${symmetry !== 'none' ? 'active' : ''}`}
            onClick={() => {
              const idx = SYMMETRY_CYCLE.indexOf(symmetry);
              onSymmetryChange(SYMMETRY_CYCLE[(idx + 1) % SYMMETRY_CYCLE.length]);
            }}
            title="Mirror Symmetry Mode (OFF / X / Y / XY)"
          >
            Sym:{symmetry.toUpperCase()}
          </button>
        </div>

        <div className="tc-row-between">
          <span className="tc-mono-label">OVERWRITE</span>
          <button
            id="btn-replace-mode"
            className={`tc-tool-mini ${replaceMode ? 'active' : ''}`}
            onClick={() => onReplaceModeChange(!replaceMode)}
            title="Overwrite Solid Cells When Painting"
          >
            {replaceMode ? 'Replace: ON' : 'Replace: OFF'}
          </button>
        </div>
      </div>
    </aside>
  );
};
