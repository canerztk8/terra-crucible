import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { ElementRegistry } from '../engine/elements/registry';
import { CATEGORY_META, ElementCategory, ElementDef } from '../engine/elements/types';

export type BrushTool = 'paint' | 'line' | 'fill' | 'erase' | 'heat' | 'cool' | 'wind' | 'blast';
export type BrushShape = 'circle' | 'square';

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
  searchRef: React.RefObject<HTMLInputElement>;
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
  searchRef,
}) => {
  const [category, setCategory] = useState<ElementCategory | 'all'>('all');
  const [query, setQuery] = useState('');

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

  const tools: Array<{ id: BrushTool; label: string }> = [
    { id: 'paint', label: 'Brush' },
    { id: 'line', label: 'Line' },
    { id: 'fill', label: 'Fill' },
    { id: 'erase', label: 'Erase' },
    { id: 'heat', label: '+Heat' },
    { id: 'cool', label: '-Cool' },
    { id: 'wind', label: 'Wind' },
    { id: 'blast', label: 'Blast' },
  ];

  return (
    <aside className="tc-palette-dock">
      <div className="tc-dock-header">
        <div className="tc-search-box">
          <Search size={13} color="#68717e" />
          <input
            id="element-search-input"
            ref={searchRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search 150+ elements (/, E)..."
          />
        </div>
        <div className="tc-cat-pills">
          {CATEGORIES.map((cat) => {
            const meta = cat === 'all' ? null : CATEGORY_META[cat];
            return (
              <button
                key={cat}
                className={`tc-cat-pill ${category === cat ? 'active' : ''}`}
                onClick={() => setCategory(cat)}
              >
                {meta && <span className="tc-cat-dot" style={{ background: meta.color }} />}
                {meta ? meta.short : 'ALL'}
              </button>
            );
          })}
        </div>
      </div>

      <div className="tc-element-grid" id="element-palette-grid">
        {filtered.map((el) => (
          <button
            key={el.key}
            id={`el-btn-${el.key}`}
            className={`tc-el-btn ${selectedId === el.id ? 'selected' : ''}`}
            onClick={() => {
              onSelectElement(el.id);
              if (tool === 'erase') onToolChange('paint');
            }}
            title={`${el.name} (${el.formula}) — ${el.description}`}
          >
            <span
              className="tc-el-swatch"
              style={{ background: el.colors[0] ?? '#808080' }}
            />
            <div className="tc-el-label">
              <span className="tc-el-name">{el.name}</span>
              <span className="tc-el-formula">{el.formula}</span>
            </div>
          </button>
        ))}
      </div>

      <div className="tc-brush-footer">
        <div className="tc-tool-strip">
          {tools.map((t) => (
            <button
              key={t.id}
              id={`tool-${t.id}`}
              className={`tc-tool-mini ${tool === t.id ? 'active' : ''}`}
              onClick={() => onToolChange(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="tc-slider-row">
          <div className="tc-row-between">
            <span className="tc-mono-label">BRUSH RADIUS</span>
            <span className="tc-mono-label">{brushSize} px</span>
          </div>
          <input
            id="brush-size-slider"
            type="range"
            min={1}
            max={28}
            value={brushSize}
            onChange={(e) => onBrushSizeChange(Number(e.target.value))}
          />
        </div>

        <div className="tc-row-between">
          <div className="tc-controls-row">
            <button
              className={`tc-tool-mini ${brushShape === 'circle' ? 'active' : ''}`}
              onClick={() => onBrushShapeChange('circle')}
            >
              Circle
            </button>
            <button
              className={`tc-tool-mini ${brushShape === 'square' ? 'active' : ''}`}
              onClick={() => onBrushShapeChange('square')}
            >
              Square
            </button>
          </div>
          <button
            id="btn-replace-mode"
            className={`tc-tool-mini ${replaceMode ? 'active' : ''}`}
            onClick={() => onReplaceModeChange(!replaceMode)}
          >
            {replaceMode ? 'Replace: ON' : 'Replace: OFF'}
          </button>
        </div>
      </div>
    </aside>
  );
};
