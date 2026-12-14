import React, { useEffect, useState } from 'react';
import { BlockEditor, BlockRenderer, type EditorJSData } from 'nextgen-block-editor';
import type { NoteTab, NoteViewMode, PotionTheme } from '../types';
import {
  BookmarkIcon,
  EditPencilIcon,
  PinIcon,
  PotionLogo,
  PreviewEyeIcon,
} from './Icons';

interface NoteCanvasProps {
  tab: NoteTab | null;
  theme: PotionTheme;
  isBookmarked: boolean;
  canvasRef: React.RefObject<HTMLDivElement | null>;
  onChangeMode: (mode: NoteViewMode) => void;
  onChangeData: (data: EditorJSData) => void;
  onRenameNote: (newTitle: string) => Promise<void>;
  onTogglePin: () => void;
  onToggleBookmark: () => void;
  onCreateNote: () => void;
}

export const NoteCanvas: React.FC<NoteCanvasProps> = ({
  tab,
  theme,
  isBookmarked,
  canvasRef,
  onChangeMode,
  onChangeData,
  onRenameNote,
  onTogglePin,
  onToggleBookmark,
  onCreateNote,
}) => {
  const [titleDraft, setTitleDraft] = useState(tab?.name || '');

  useEffect(() => {
    setTitleDraft(tab?.name || '');
  }, [tab?.path, tab?.name]);

  if (!tab) {
    return (
      <main className="potion-workspace">
        <div className="potion-empty-state">
          <PotionLogo size={42} />
          <h2>Your calm space for ideas</h2>
          <p>
            Select a note from the sidebar or create a new one. Every note is saved locally to your
            folder with instant Edit and Preview modes.
          </p>
          <button type="button" className="potion-btn-primary" onClick={onCreateNote}>
            Create New Note
          </button>
        </div>
      </main>
    );
  }

  const parts = tab.relPath.replace(/\.md$/i, '').split('/');
  const folderCrumb = parts.length > 1 ? parts.slice(0, -1).join(' / ') : '';
  const editorTheme = theme === 'obsidian' ? 'dark' : 'light';

  const commitTitle = () => {
    const clean = titleDraft.trim();
    if (clean && clean !== tab.name) {
      void onRenameNote(clean);
    } else {
      setTitleDraft(tab.name);
    }
  };

  return (
    <main className="potion-workspace">
      {/* Note Header Bar with Editing & Preview Mode Icons */}
      <div className="potion-note-bar">
        <div className="potion-breadcrumb" title={tab.relPath}>
          {folderCrumb && (
            <>
              <span>{folderCrumb}</span>
              <span>/</span>
            </>
          )}
          <span className="potion-breadcrumb-current">{tab.name}</span>
        </div>

        <div className="potion-note-controls">
          {/* Edit & Preview Mode Icons in Each Note */}
          <div className="potion-mode-switch" role="group" aria-label="Note mode">
            <button
              type="button"
              className={`potion-mode-btn${tab.mode === 'edit' ? ' is-active' : ''}`}
              title="Editing Mode (Ctrl+E)"
              onClick={() => onChangeMode('edit')}
            >
              <EditPencilIcon size={13} />
              <span>Edit</span>
            </button>
            <button
              type="button"
              className={`potion-mode-btn${tab.mode === 'preview' ? ' is-active' : ''}`}
              title="Preview / Reading Mode (Ctrl+E)"
              onClick={() => onChangeMode('preview')}
            >
              <PreviewEyeIcon size={13} />
              <span>Preview</span>
            </button>
          </div>

          <button
            type="button"
            className={`potion-icon-btn${tab.pinned ? ' is-active' : ''}`}
            title={tab.pinned ? 'Unpin Tab' : 'Pin Tab'}
            onClick={onTogglePin}
          >
            <PinIcon size={14} />
          </button>
          <button
            type="button"
            className={`potion-icon-btn${isBookmarked ? ' is-active' : ''}`}
            title={isBookmarked ? 'Remove Bookmark' : 'Bookmark Note'}
            onClick={onToggleBookmark}
          >
            <BookmarkIcon size={14} filled={isBookmarked} />
          </button>
        </div>
      </div>

      {/* Centered Editorial Canvas */}
      <div className="potion-canvas-scroll" ref={canvasRef}>
        <div className="potion-canvas-inner">
          {tab.mode === 'edit' ? (
            <input
              type="text"
              className="potion-note-title-input"
              value={titleDraft}
              placeholder="Untitled"
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur();
                }
              }}
            />
          ) : (
            <h1 className="potion-note-title-input" style={{ cursor: 'default' }}>
              {tab.name}
            </h1>
          )}

          <div className="potion-editor-host" data-ng-theme={editorTheme}>
            {tab.mode === 'edit' ? (
              <BlockEditor
                key={`${tab.path}::edit`}
                initialData={tab.data}
                placeholder="Start writing, or press / for rich blocks…"
                showStats={false}
                showAiBar={false}
                coupledPreview={true}
                onChange={onChangeData}
              />
            ) : (
              <BlockRenderer
                key={`${tab.path}::preview`}
                data={tab.data}
                theme={editorTheme}
                showPlaceholders={false}
              />
            )}
          </div>
        </div>
      </div>
    </main>
  );
};
