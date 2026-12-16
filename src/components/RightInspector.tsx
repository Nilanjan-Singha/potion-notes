import React, { useState } from 'react';
import type { NoteTab, OutlineItem } from '../types';
import type { BacklinkIndex } from '../utils/backlinks';
import { ChevronDownIcon, ChevronRightIcon, FileTextIcon, PlusIcon } from './Icons';

interface RightInspectorProps {
  tab: NoteTab | null;
  outline: OutlineItem[];
  backlinks?: BacklinkIndex;
  stats: { words: number; chars: number; blocks: number; readMins: number };
  onJumpToHeading: (index: number) => void;
  onOpenBacklink?: (path: string, inSplit?: boolean) => void;
  onOpenOrCreateWikiLink?: (targetTitle: string, inSplit?: boolean) => void;
}

export const RightInspector: React.FC<RightInspectorProps> = ({
  tab,
  outline,
  backlinks,
  stats,
  onJumpToHeading,
  onOpenBacklink,
  onOpenOrCreateWikiLink,
}) => {
  const [showUnlinked, setShowUnlinked] = useState(false);

  const modifiedLabel = tab?.mtimeMs
    ? new Date(tab.mtimeMs).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';

  const linked = backlinks?.linked || [];
  const unlinked = backlinks?.unlinked || [];
  const outgoing = backlinks?.outgoing || [];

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

      {/* Backlinks (Linked & Unlinked Mentions) */}
      {tab && tab.kind === 'note' && (
        <div className="potion-inspector-section">
          <div className="potion-bl-sec-head">
            <h4>Backlinks</h4>
            <span className="potion-bl-count">{linked.length}</span>
          </div>

          {linked.length === 0 ? (
            <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.45 }}>
              No notes link here yet. Type <code>[[{tab.name}]]</code> in another note to connect it.
            </div>
          ) : (
            <div className="potion-bl-list">
              {linked.map((entry) => (
                <button
                  key={entry.sourcePath}
                  type="button"
                  className="potion-bl-card"
                  title="Click to open · Alt+Click to open in Split Pane"
                  onClick={(e) => onOpenBacklink?.(entry.sourcePath, e.altKey)}
                >
                  <div className="potion-bl-card-head">
                    <FileTextIcon size={12} />
                    <span className="potion-bl-card-title">{entry.sourceName}</span>
                    {entry.count > 1 && <span className="potion-bl-badge">{entry.count}</span>}
                  </div>
                  <div className="potion-bl-card-snippet">{entry.snippet}</div>
                </button>
              ))}
            </div>
          )}

          {unlinked.length > 0 && (
            <div className="potion-bl-unlinked-wrap">
              <button
                type="button"
                className="potion-bl-unlinked-toggle"
                onClick={() => setShowUnlinked((v) => !v)}
              >
                {showUnlinked ? <ChevronDownIcon size={12} /> : <ChevronRightIcon size={12} />}
                <span>Unlinked mentions</span>
                <span className="potion-bl-count">{unlinked.length}</span>
              </button>
              {showUnlinked && (
                <div className="potion-bl-list" style={{ marginTop: 6 }}>
                  {unlinked.map((entry) => (
                    <button
                      key={entry.sourcePath}
                      type="button"
                      className="potion-bl-card is-unlinked"
                      title="Click to open · Alt+Click to open in Split Pane"
                      onClick={(e) => onOpenBacklink?.(entry.sourcePath, e.altKey)}
                    >
                      <div className="potion-bl-card-head">
                        <FileTextIcon size={12} />
                        <span className="potion-bl-card-title">{entry.sourceName}</span>
                      </div>
                      <div className="potion-bl-card-snippet">{entry.snippet}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Outgoing [[WikiLinks]] */}
      {tab && tab.kind === 'note' && outgoing.length > 0 && (
        <div className="potion-inspector-section">
          <div className="potion-bl-sec-head">
            <h4>Outgoing Links</h4>
            <span className="potion-bl-count">{outgoing.length}</span>
          </div>
          <div className="potion-bl-outgoing-list">
            {outgoing.map((link) => (
              <button
                key={link.targetTitle}
                type="button"
                className={`potion-bl-out-chip${link.resolvedPath ? '' : ' is-unresolved'}`}
                title={
                  link.resolvedPath
                    ? `Open "${link.resolvedName || link.targetTitle}" (Alt+Click for split)`
                    : `Create and open "${link.targetTitle}"`
                }
                onClick={(e) => {
                  if (link.resolvedPath) {
                    onOpenBacklink?.(link.resolvedPath, e.altKey);
                  } else {
                    onOpenOrCreateWikiLink?.(link.targetTitle, e.altKey);
                  }
                }}
              >
                {link.resolvedPath ? <FileTextIcon size={11} /> : <PlusIcon size={11} />}
                <span>{link.alias || link.targetTitle}</span>
                {!link.resolvedPath && <span className="potion-bl-create-tag">New</span>}
              </button>
            ))}
          </div>
        </div>
      )}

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
            <span className="potion-meta-label">Wiki Link</span>
            <span className="potion-meta-val">[[Note]]</span>
            <span className="potion-meta-label">Command Palette</span>
            <span className="potion-meta-val">Ctrl + P</span>
          </div>
        </div>
      )}
    </aside>
  );
};
