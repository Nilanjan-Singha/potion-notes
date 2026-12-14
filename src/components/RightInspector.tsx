import React from 'react';
import type { NoteTab, OutlineItem } from '../types';

interface RightInspectorProps {
  tab: NoteTab | null;
  outline: OutlineItem[];
  stats: { words: number; chars: number; blocks: number; readMins: number };
  onJumpToHeading: (index: number) => void;
}

export const RightInspector: React.FC<RightInspectorProps> = ({
  tab,
  outline,
  stats,
  onJumpToHeading,
}) => {
  const modifiedLabel = tab?.mtimeMs
    ? new Date(tab.mtimeMs).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';

  return (
    <aside className="potion-right-sidebar">
      <div className="potion-inspector-section">
        <h4>Outline</h4>
        {outline.length === 0 ? (
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Add headings to see a live table of contents.
          </div>
        ) : (
          <div className="potion-outline-list">
            {outline.map((item) => (
              <button
                key={item.id}
                type="button"
                className="potion-outline-item"
                style={{ paddingLeft: 8 + (item.level - 1) * 11 }}
                onClick={() => onJumpToHeading(item.index)}
              >
                {item.text}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="potion-inspector-section">
        <h4>Note Details</h4>
        <div className="potion-meta-grid">
          <span className="potion-meta-label">Words</span>
          <span className="potion-meta-val">{stats.words}</span>
          <span className="potion-meta-label">Characters</span>
          <span className="potion-meta-val">{stats.chars}</span>
          <span className="potion-meta-label">Blocks</span>
          <span className="potion-meta-val">{stats.blocks}</span>
          <span className="potion-meta-label">Read time</span>
          <span className="potion-meta-val">~{stats.readMins} min</span>
          <span className="potion-meta-label">Modified</span>
          <span className="potion-meta-val">{modifiedLabel}</span>
          <span className="potion-meta-label">Mode</span>
          <span className="potion-meta-val" style={{ textTransform: 'capitalize' }}>
            {tab?.mode || '—'}
          </span>
        </div>
      </div>

      {tab && (
        <div className="potion-inspector-section">
          <h4>Shortcuts</h4>
          <div className="potion-meta-grid">
            <span className="potion-meta-label">Edit / Preview</span>
            <span className="potion-meta-val">Ctrl + E</span>
            <span className="potion-meta-label">New Note</span>
            <span className="potion-meta-val">Ctrl + N</span>
            <span className="potion-meta-label">Search Vault</span>
            <span className="potion-meta-val">Ctrl + F</span>
            <span className="potion-meta-label">Block Menu</span>
            <span className="potion-meta-val">/ or Ctrl + K</span>
          </div>
        </div>
      )}
    </aside>
  );
};
