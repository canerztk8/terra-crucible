import React, { useState } from 'react';
import { Lock, Unlock, Hammer, Sun, Download, X } from 'lucide-react';
import { DEFAULT_LOCKED_IDS, REFERENCE_CANDIDATES, ReferenceItem } from '../../data/referenceRegistry';
import { resolveRefSrc } from '../../data/embeddedRefs';

export type { ReferenceItem };

interface ReferenceGalleryModalProps {
  onClose: () => void;
  onSendToAssetForge: (path: string) => void;
  onCompareInLightingLab: (path: string) => void;
}

const STORAGE_KEY = 'terra_crucible_locked_refs_v2';

export const ReferenceGalleryModal: React.FC<ReferenceGalleryModalProps> = ({
  onClose,
  onSendToAssetForge,
  onCompareInLightingLab,
}) => {
  const [items] = useState<ReferenceItem[]>(REFERENCE_CANDIDATES);
  const [lockedIds, setLockedIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : DEFAULT_LOCKED_IDS;
    } catch {
      return DEFAULT_LOCKED_IDS;
    }
  });

  const toggleLock = (id: string) => {
    const next = lockedIds.includes(id)
      ? lockedIds.filter((x) => x !== id)
      : [...lockedIds, id];
    setLockedIds(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const exportRegistry = () => {
    const payload = items.map((it) => ({
      ...it,
      status: lockedIds.includes(it.id) ? 'locked' : 'candidate',
    }));
    const blob = new Blob([JSON.stringify({ references: payload }, null, 2)], {
      type: 'application/json',
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'terra-crucible-locked-references.json';
    a.click();
  };

  const groups: Array<{ key: 'world' | 'protagonist' | 'prop'; label: string }> = [
    { key: 'world', label: 'World & Lighting Benchmarks (Select 1 to Lock)' },
    { key: 'protagonist', label: 'Protagonist Candidates — Field Scientist' },
    { key: 'prop', label: 'Entities & Destructible World Props' },
  ];

  return (
    <div className="tc-modal-backdrop" id="reference-gallery-modal" onClick={onClose}>
      <div className="tc-modal" onClick={(e) => e.stopPropagation()}>
        <div className="tc-modal-head">
          <div>
            <h2>Reference Bible &amp; Candidate Lock Gallery</h2>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
              Select &amp; lock master visual references for consistent Phase 2 assets, lighting, and motion curves.
            </div>
          </div>
          <div className="tc-controls-row">
            <button className="tc-btn" onClick={exportRegistry}>
              <Download size={13} /> Export Locked JSON
            </button>
            <button className="tc-btn" onClick={onClose}>
              <X size={14} /> Close
            </button>
          </div>
        </div>

        <div className="tc-modal-body">
          {groups.map((grp) => {
            const list = items.filter((i) => i.group === grp.key);
            return (
              <section key={grp.key}>
                <div className="tc-section-title" style={{ marginBottom: 8 }}>{grp.label}</div>
                <div className="tc-ref-grid">
                  {list.map((item) => {
                    const isLocked = lockedIds.includes(item.id);
                    return (
                      <div key={item.id} className={`tc-ref-item ${isLocked ? 'locked' : ''}`}>
                        <img className="tc-ref-thumb" src={resolveRefSrc(item.path)} alt={item.title} />
                        <div className="tc-ref-meta">
                          <div className="tc-row-between">
                            <span className={`tc-tag ${isLocked ? 'locked' : ''}`}>
                              {isLocked ? 'LOCKED' : item.recommended ? 'RECOMMENDED' : 'CANDIDATE'}
                            </span>
                            <span className="tc-mono-label" style={{ fontSize: 9.5 }}>
                              {item.source === 'ai_generated' ? 'AI Render' : '1px Prototype'}
                            </span>
                          </div>
                          <div className="tc-ref-title">{item.title}</div>
                          <div className="tc-ref-desc">{item.description}</div>
                          <div className="tc-controls-row" style={{ marginTop: 4 }}>
                            <button
                              id={`lock-ref-${item.id}`}
                              className={`tc-btn ${isLocked ? 'primary' : ''}`}
                              style={{ flex: 1, justifyContent: 'center' }}
                              onClick={() => toggleLock(item.id)}
                            >
                              {isLocked ? <Lock size={12} /> : <Unlock size={12} />}
                              {isLocked ? 'Locked' : 'Lock Ref'}
                            </button>
                            {item.group === 'world' ? (
                              <button
                                className="tc-btn"
                                onClick={() => {
                                  onCompareInLightingLab(item.path);
                                  onClose();
                                }}
                                title="Overlay in Lighting Lab"
                              >
                                <Sun size={12} /> Match
                              </button>
                            ) : (
                              <button
                                className="tc-btn"
                                onClick={() => {
                                  onSendToAssetForge(item.path);
                                  onClose();
                                }}
                                title="Open in Asset Forge"
                              >
                                <Hammer size={12} /> Forge
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
};
