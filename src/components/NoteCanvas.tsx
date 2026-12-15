import React, { useEffect, useState } from 'react';
import { BlockEditor, BlockRenderer, type EditorJSData } from 'nextgen-block-editor';
import { isDarkPotionTheme, type NoteTab, type NoteViewMode, type PotionTheme } from '../types';
import { encodeNoteContent, formatRelativeTime } from '../utils/noteCodec';
import {
  EditPencilIcon,
  FileTextIcon,
  FolderIcon,
  PinIcon,
  PlusIcon,
  PotionLogo,
  PreviewEyeIcon,
  ShareIcon,
  StarIcon,
} from './Icons';

interface NoteCanvasProps {
  tab: NoteTab | null;
  theme: PotionTheme;
  enabledBlocks: string[];
  isStarred: boolean;
  canvasRef: React.RefObject<HTMLDivElement | null>;
  onChangeMode: (mode: NoteViewMode) => void;
  onChangeData: (data: EditorJSData) => void;
  onChangeTags: (tags: string[]) => void;
  onRenameNote: (newTitle: string) => Promise<void>;
  onTogglePin: () => void;
  onToggleStar: () => void;
  onCreateNote: () => void;
}

export const NoteCanvas: React.FC<NoteCanvasProps> = ({
  tab,
  theme,
  enabledBlocks,
  isStarred,
  canvasRef,
  onChangeMode,
  onChangeData,
  onChangeTags,
  onRenameNote,
  onTogglePin,
  onToggleStar,
  onCreateNote,
}) => {
  const [titleDraft, setTitleDraft] = useState(tab?.name || '');
  const [addingTag, setAddingTag] = useState(false);
  const [tagDraft, setTagDraft] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setTitleDraft(tab?.name || '');
    setAddingTag(false);
    setTagDraft('');
  }, [tab?.path, tab?.name]);

  if (!tab) {
    return (
      <main className="potion-workspace">
        <div className="potion-empty-state">
          <PotionLogo size={42} />
          <h2>Your calm space for ideas</h2>
          <p>
            Select a note from the sidebar or create a new one. Every note supports instant Edit
            and Preview modes on top of nextgen-block-editor.
          </p>
          <button type="button" className="potion-btn-primary" onClick={onCreateNote}>
            Create New Note
          </button>
        </div>
      </main>
    );
  }

  const segments = tab.relPath.replace(/\.(md|markdown|txt)$/i, '').split('/').filter(Boolean);
  const folderSegments = segments.slice(0, -1);
  const editorTheme = isDarkPotionTheme(theme) ? 'dark' : 'light';
  const effectiveEnabledBlocks = React.useMemo(() => {
    const set = new Set<string>(
      enabledBlocks.map((b) => (b === 'checklist' ? 'todo' : b))
    );
    // Always register EditorJS 'header' tool whenever heading aliases are enabled
    if (set.has('h1') || set.has('h2') || set.has('h3')) {
      set.add('header');
    }
    return Array.from(set);
  }, [enabledBlocks]);

  const commitTitle = () => {
    const clean = titleDraft.trim();
    if (clean && clean !== tab.name) {
      void onRenameNote(clean);
    } else {
      setTitleDraft(tab.name);
    }
  };

  const commitTag = () => {
    const clean = tagDraft.trim();
    setAddingTag(false);
    setTagDraft('');
    if (!clean || tab.tags.includes(clean)) return;
    onChangeTags([...tab.tags, clean]);
  };

  const removeTag = (tagToRemove: string) => {
    onChangeTags(tab.tags.filter((t) => t !== tagToRemove));
  };

  const handleCopyMarkdown = () => {
    const md = encodeNoteContent(tab.data, tab.tags);
    void navigator.clipboard?.writeText(md);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  return (
    <main className="potion-workspace">
      {/* Top Breadcrumb + Edit/Preview Icons + Star/Share Controls */}
      <div className="potion-note-bar">
        <div className="potion-breadcrumb" title={tab.relPath}>
          {folderSegments.map((seg, i) => (
            <React.Fragment key={`${seg}-${i}`}>
              <FolderIcon size={12} />
              <span>{seg}</span>
              <span className="potion-breadcrumb-sep">/</span>
            </React.Fragment>
          ))}
          <FileTextIcon size={12} />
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
            className={`potion-icon-btn${isStarred ? ' is-starred' : ''}`}
            title={isStarred ? 'Remove from Favourites' : 'Add to Favourites'}
            onClick={onToggleStar}
          >
            <StarIcon size={15} filled={isStarred} />
          </button>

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
            className="potion-icon-btn"
            title={copied ? 'Copied Markdown!' : 'Copy Markdown'}
            onClick={handleCopyMarkdown}
          >
            <ShareIcon size={14} />
          </button>
        </div>
      </div>

      {/* Centered Editorial Canvas */}
      <div className="potion-canvas-scroll" ref={canvasRef}>
        <div className="potion-canvas-inner">
          {/* Colored Tag Pills Row */}
          <div className="potion-tags-row">
            {tab.tags.map((tag, idx) => (
              <span key={tag} className={`potion-tag-pill tone-${idx % 5}`}>
                <span>{tag}</span>
                {tab.mode === 'edit' && (
                  <button
                    type="button"
                    className="potion-tag-remove"
                    aria-label={`Remove tag ${tag}`}
                    onClick={() => removeTag(tag)}
                  >
                    ×
                  </button>
                )}
              </span>
            ))}

            {tab.mode === 'edit' &&
              (addingTag ? (
                <input
                  type="text"
                  className="potion-tag-input"
                  placeholder="Tag name..."
                  autoFocus
                  value={tagDraft}
                  onChange={(e) => setTagDraft(e.target.value)}
                  onBlur={commitTag}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitTag();
                    if (e.key === 'Escape') {
                      setAddingTag(false);
                      setTagDraft('');
                    }
                  }}
                />
              ) : (
                <button
                  type="button"
                  className="potion-tag-add-btn"
                  onClick={() => setAddingTag(true)}
                >
                  <PlusIcon size={11} /> Tag
                </button>
              ))}
          </div>

          {/* Editorial Title */}
          {tab.mode === 'edit' ? (
            <input
              type="text"
              className="potion-note-title-input"
              value={titleDraft}
              placeholder="Untitled"
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur();
              }}
            />
          ) : (
            <h1 className="potion-note-title-input" style={{ cursor: 'default' }}>
              {tab.name}
            </h1>
          )}

          {/* Relative Timestamp Metadata Subline */}
          <div className="potion-note-meta-line">
            <span>Created {formatRelativeTime(tab.birthtimeMs || tab.mtimeMs)}</span>
            <span>•</span>
            <span>Last modified {formatRelativeTime(tab.mtimeMs)}</span>
          </div>

          {/* nextgen-block-editor (Edit or Preview Mode) */}
          <div
            className={`potion-editor-host${editorTheme === 'dark' ? ' dark' : ''}`}
            data-theme={editorTheme}
            data-ng-theme={editorTheme}
          >
            {tab.mode === 'edit' ? (
              <BlockEditor
                key={`${tab.path}::edit::${effectiveEnabledBlocks.join(',')}::${tab.dictationRev || 0}`}
                initialData={tab.data}
                enabledTools={effectiveEnabledBlocks}
                allowToolConfiguration={false}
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
