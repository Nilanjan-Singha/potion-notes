import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatClock, type FocusTimerState } from '../hooks/useFocusTimer';
import { isPermanentJournalFolder } from '../utils/dailyJournal';
import type {
  DashboardMusicPlayer,
  PotionSpace,
  SearchResult,
  VaultFileNode,
  VaultNode,
  WorkspaceView,
} from '../types';
import {
  ArchiveIcon,
  BellIcon,
  CalendarIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ChevronsUpDownIcon,
  ClockIcon,
  FileTextIcon,
  FocusTimerIcon,
  FolderIcon,
  GridIcon,
  HeadphonesIcon,
  HelpCircleIcon,
  NetworkGraphIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  SparklesIcon,
  SplitPaneIcon,
  StarIcon,
  TrackerIcon,
  TrashIcon,
} from './Icons';

interface SidebarProps {
  width: number;
  vaultName: string;
  spaces: PotionSpace[];
  activeSpace: PotionSpace;
  activeView: WorkspaceView;
  tree: VaultNode[];
  activePath: string | null;
  bookmarks: string[];
  taskCount: number;
  reminderCount: number;
  trackerCount: number;
  archivedCount: number;
  deletedCount: number;
  focusTimer: FocusTimerState;
  musicPlayer: DashboardMusicPlayer;
  searchOpen: boolean;
  searchQuery: string;
  caseSensitive: boolean;
  searchResults: SearchResult[];
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  onSelectSpace: (spaceId: string) => void;
  onCreateSpace: (name: string) => Promise<void>;
  onSelectView: (view: WorkspaceView) => void;
  onSearchQueryChange: (q: string) => void;
  onToggleCaseSensitive: () => void;
  onCloseSearch: () => void;
  onOpenNote: (filePath: string) => void;
  onOpenInSplit: (filePath: string) => void;
  onCreateNote: (folderPath?: string | null) => void;
  onCreateFolder: (parentPath?: string | null) => void;
  onRenameEntry: (targetPath: string, newName: string) => Promise<void>;
  onMoveEntry: (sourcePath: string, targetFolderPath: string | null) => Promise<void>;
  onArchiveEntry: (targetPath: string) => Promise<void>;
  onDeleteEntry: (targetPath: string) => Promise<void>;
  onToggleBookmark: (filePath: string) => void;
  onRevealInExplorer: (targetPath: string) => void;
  onChooseVault: () => void;
  onOpenTour: () => void;
  onOpenSettings: () => void;
}

const ACCENT_DOTS = ['#4ade80', '#f59e0b', '#60a5fa', '#f472b6', '#a78bfa', '#34d399'];

function flattenFiles(nodes: VaultNode[]): VaultFileNode[] {
  const out: VaultFileNode[] = [];
  for (const n of nodes) {
    if (n.type === 'file') out.push(n);
    else out.push(...flattenFiles(n.children));
  }
  return out;
}

function hashColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i += 1) h = (h * 31 + name.charCodeAt(i)) | 0;
  return ACCENT_DOTS[Math.abs(h) % ACCENT_DOTS.length];
}

export const Sidebar: React.FC<SidebarProps> = ({
  width,
  vaultName,
  spaces,
  activeSpace,
  activeView,
  tree,
  activePath,
  bookmarks,
  taskCount,
  reminderCount,
  trackerCount,
  archivedCount,
  deletedCount,
  focusTimer,
  musicPlayer,
  searchOpen,
  searchQuery,
  caseSensitive,
  searchResults,
  searchInputRef,
  onSelectSpace,
  onCreateSpace,
  onSelectView,
  onSearchQueryChange,
  onToggleCaseSensitive,
  onCloseSearch,
  onOpenNote,
  onOpenInSplit,
  onCreateNote,
  onCreateFolder,
  onRenameEntry,
  onMoveEntry,
  onArchiveEntry,
  onDeleteEntry,
  onToggleBookmark,
  onRevealInExplorer,
  onChooseVault,
  onOpenTour,
  onOpenSettings,
}) => {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [favouritesListOpen, setFavouritesListOpen] = useState(false);
  const [recentListOpen, setRecentListOpen] = useState(false);
  const [spaceMenuOpen, setSpaceMenuOpen] = useState(false);
  const [creatingSpace, setCreatingSpace] = useState(false);
  const [newSpaceName, setNewSpaceName] = useState('');
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [draggingPath, setDraggingPath] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    node: VaultNode;
  } | null>(null);

  const allFiles = useMemo(() => flattenFiles(tree), [tree]);
  const recentFiles = useMemo(
    () => [...allFiles].sort((a, b) => b.mtimeMs - a.mtimeMs).slice(0, 6),
    [allFiles]
  );
  const draftCount = useMemo(
    () => allFiles.filter((f) => /draft/i.test(f.relPath)).length,
    [allFiles]
  );

  const isFolderOpen = (node: VaultNode) => !!expanded[node.path];
  const toggleFolder = (node: VaultNode) => {
    setExpanded((prev) => ({ ...prev, [node.path]: !prev[node.path] }));
  };

  const startRename = (node: VaultNode) => {
    setRenamingPath(node.path);
    setRenameDraft(node.name);
    setContextMenu(null);
  };

  const commitRename = async (targetPath: string) => {
    const trimmed = renameDraft.trim();
    setRenamingPath(null);
    if (!trimmed) return;
    try {
      await onRenameEntry(targetPath, trimmed);
    } catch {
      // ignore
    }
  };

  const renderTree = (nodes: VaultNode[], depth = 0): React.ReactNode => {
    return nodes.map((node) => {
      const isRenaming = renamingPath === node.path;
      const padLeft = 8 + depth * 13;

      if (node.type === 'folder') {
        const isOpen = isFolderOpen(node);
        const isOver = dropTarget === node.path;
        return (
          <React.Fragment key={node.path}>
            <div
              className={`potion-tree-row${isOver ? ' is-drop-target' : ''}`}
              style={{ paddingLeft: padLeft }}
              draggable={!isRenaming}
              onDragStart={(e) => {
                e.stopPropagation();
                e.dataTransfer.setData('text/potion-path', node.path);
                e.dataTransfer.effectAllowed = 'move';
                setDraggingPath(node.path);
              }}
              onDragEnd={() => {
                setDraggingPath(null);
                setDropTarget(null);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (draggingPath && draggingPath !== node.path) {
                  setDropTarget(node.path);
                }
              }}
              onDragLeave={() => {
                if (dropTarget === node.path) setDropTarget(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                const src = e.dataTransfer.getData('text/potion-path') || draggingPath;
                setDraggingPath(null);
                setDropTarget(null);
                if (src && src !== node.path) {
                  setExpanded((prev) => ({ ...prev, [node.path]: true }));
                  void onMoveEntry(src, node.path);
                }
              }}
              onClick={() => toggleFolder(node)}
              onContextMenu={(e) => {
                e.preventDefault();
                setContextMenu({ x: e.clientX, y: e.clientY, node });
              }}
            >
              <span className="potion-tree-chevron">
                {isOpen ? <ChevronDownIcon size={11} /> : <ChevronRightIcon size={11} />}
              </span>
              {depth === 0 ? (
                <span className="potion-folder-dot" style={{ background: hashColor(node.name) }} />
              ) : (
                <FolderIcon size={13} />
              )}
              {isRenaming ? (
                <input
                  className="potion-tree-rename-input"
                  value={renameDraft}
                  autoFocus
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  onBlur={() => void commitRename(node.path)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void commitRename(node.path);
                    if (e.key === 'Escape') setRenamingPath(null);
                  }}
                />
              ) : (
                <span className="potion-tree-label">{node.name}</span>
              )}
            </div>
            {isOpen && renderTree(node.children, depth + 1)}
          </React.Fragment>
        );
      }

      const isActive = activeView === 'editor' && node.path === activePath;
      return (
        <div
          key={node.path}
          className={`potion-tree-row${isActive ? ' is-active' : ''}`}
          style={{ paddingLeft: padLeft + 13 }}
          draggable={!isRenaming}
          onDragStart={(e) => {
            e.stopPropagation();
            e.dataTransfer.setData('text/potion-path', node.path);
            e.dataTransfer.effectAllowed = 'move';
            setDraggingPath(node.path);
          }}
          onDragEnd={() => {
            setDraggingPath(null);
            setDropTarget(null);
          }}
          onClick={() => onOpenNote(node.path)}
          onContextMenu={(e) => {
            e.preventDefault();
            setContextMenu({ x: e.clientX, y: e.clientY, node });
          }}
          title={node.relPath}
        >
          <FileTextIcon size={13} />
          {isRenaming ? (
            <input
              className="potion-tree-rename-input"
              value={renameDraft}
              autoFocus
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => setRenameDraft(e.target.value)}
              onBlur={() => void commitRename(node.path)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void commitRename(node.path);
                if (e.key === 'Escape') setRenamingPath(null);
              }}
            />
          ) : (
            <span className="potion-tree-label">{node.name}</span>
          )}
        </div>
      );
    });
  };

  return (
    <aside
      className="potion-sidebar"
      style={{ width }}
      onClick={() => {
        if (contextMenu) setContextMenu(null);
        if (spaceMenuOpen) setSpaceMenuOpen(false);
      }}
    >
      {/* Spaces (Workspaces) Switcher */}
      <div className="potion-space-wrap" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="potion-space-trigger"
          onClick={() => {
            setSpaceMenuOpen((v) => !v);
            setCreatingSpace(false);
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <span className="potion-folder-dot" style={{ background: activeSpace.color }} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {activeSpace.name}
            </span>
          </span>
          <ChevronsUpDownIcon size={13} />
        </button>

        {spaceMenuOpen && (
          <div className="potion-space-menu">
            <div className="potion-section-header" style={{ padding: '4px 8px' }}>
              <span>Spaces</span>
            </div>
            {spaces.map((sp) => (
              <button
                key={sp.id}
                type="button"
                className={`potion-space-item${sp.id === activeSpace.id ? ' is-active' : ''}`}
                onClick={() => {
                  onSelectSpace(sp.id);
                  setSpaceMenuOpen(false);
                }}
              >
                <span className="potion-folder-dot" style={{ background: sp.color }} />
                <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {sp.name}
                </span>
              </button>
            ))}

            <div className="potion-menu-sep" />

            {creatingSpace ? (
              <form
                className="potion-space-create-row"
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = newSpaceName.trim();
                  if (!clean) return;
                  void onCreateSpace(clean);
                  setNewSpaceName('');
                  setCreatingSpace(false);
                  setSpaceMenuOpen(false);
                }}
              >
                <input
                  type="text"
                  autoFocus
                  placeholder="Space name..."
                  value={newSpaceName}
                  onChange={(e) => setNewSpaceName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setCreatingSpace(false);
                  }}
                />
                <button
                  type="submit"
                  className="potion-btn-primary"
                  style={{ height: 28, padding: '0 10px', fontSize: 12 }}
                >
                  Add
                </button>
              </form>
            ) : (
              <button
                type="button"
                className="potion-space-item"
                onClick={() => setCreatingSpace(true)}
              >
                <PlusIcon size={13} /> New Space
              </button>
            )}
          </div>
        )}
      </div>

      {/* Expandable Inline Search (triggered via top-right Search icon or Ctrl+F) */}
      {searchOpen && (
        <div className="potion-search-inline">
          <div className="potion-search-box">
            <SearchIcon size={13} />
            <input
              ref={searchInputRef}
              type="text"
              className="potion-search-input"
              placeholder="Search notes..."
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') onCloseSearch();
              }}
            />
            <button
              type="button"
              className={`potion-case-btn${caseSensitive ? ' is-active' : ''}`}
              title="Match case"
              onClick={onToggleCaseSensitive}
            >
              Aa
            </button>
          </div>
          {searchQuery.trim() && (
            <div className="potion-search-results">
              {searchResults.length === 0 ? (
                <div className="potion-search-empty">No matches found.</div>
              ) : (
                searchResults.map((res) => (
                  <button
                    key={res.path}
                    type="button"
                    className="potion-search-item"
                    onClick={() => onOpenNote(res.path)}
                  >
                    <span className="potion-search-item-title">{res.name}</span>
                    {res.snippet && (
                      <span className="potion-search-item-snippet">{res.snippet}</span>
                    )}
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Primary Workspace Views: Curation, All Docs, Tasks, Calendar, Reminders, Focus */}
      <div className="potion-nav-block">
        <button
          type="button"
          className={`potion-nav-action${activeView === 'curation' ? ' is-active' : ''}`}
          onClick={() => onSelectView('curation')}
        >
          <SparklesIcon size={14} />
          <span className="potion-nav-action-label">Curation</span>
        </button>

        <button
          type="button"
          className={`potion-nav-action${activeView === 'all-docs' ? ' is-active' : ''}`}
          onClick={() => onSelectView('all-docs')}
        >
          <GridIcon size={14} />
          <span className="potion-nav-action-label">All Docs</span>
          {allFiles.length > 0 && <span className="potion-count-badge">{allFiles.length}</span>}
        </button>

        <button
          type="button"
          className={`potion-nav-action${activeView === 'tasks' ? ' is-active' : ''}`}
          onClick={() => onSelectView('tasks')}
        >
          <CheckCircleIcon size={14} />
          <span className="potion-nav-action-label">Tasks</span>
          {taskCount > 0 && <span className="potion-count-badge">{taskCount}</span>}
        </button>

        <button
          type="button"
          className={`potion-nav-action${activeView === 'calendar' ? ' is-active' : ''}`}
          onClick={() => onSelectView('calendar')}
        >
          <CalendarIcon size={14} />
          <span className="potion-nav-action-label">Calendar</span>
        </button>

        <button
          type="button"
          className={`potion-nav-action${activeView === 'reminders' ? ' is-active' : ''}`}
          onClick={() => onSelectView('reminders')}
        >
          <BellIcon size={14} />
          <span className="potion-nav-action-label">Reminders</span>
          {reminderCount > 0 && <span className="potion-count-badge">{reminderCount}</span>}
        </button>

        <button
          type="button"
          className={`potion-nav-action${activeView === 'focus' ? ' is-active' : ''}`}
          onClick={() => onSelectView('focus')}
        >
          <FocusTimerIcon size={14} />
          <span className="potion-nav-action-label">Focus</span>
        </button>

        <button
          type="button"
          className={`potion-nav-action${activeView === 'tracker' ? ' is-active' : ''}`}
          onClick={() => onSelectView('tracker')}
        >
          <TrackerIcon size={14} />
          <span className="potion-nav-action-label">Tracker</span>
          {trackerCount > 0 && <span className="potion-count-badge">{trackerCount}</span>}
        </button>

        <button
          type="button"
          className={`potion-nav-action${activeView === 'connections' ? ' is-active' : ''}`}
          onClick={() => onSelectView('connections')}
        >
          <NetworkGraphIcon size={14} />
          <span className="potion-nav-action-label">Connections</span>
        </button>
      </div>

      <div className="potion-sidebar-divider" />

      {/* Scrollable Library Folder + Favourites + My Folders */}
      <div className="potion-sidebar-scroll">
        {/* Collapsible Library Folder (Recent, Drafts, Archived, Deleted) */}
        <div
          className="potion-tree-row"
          style={{ paddingLeft: 8 }}
          onClick={() => setLibraryOpen((v) => !v)}
        >
          <span className="potion-tree-chevron">
            {libraryOpen ? <ChevronDownIcon size={11} /> : <ChevronRightIcon size={11} />}
          </span>
          <FolderIcon size={13} />
          <span className="potion-tree-label">Library</span>
        </div>

        {libraryOpen && (
          <div style={{ paddingLeft: 14, display: 'flex', flexDirection: 'column', gap: 1 }}>
            <button
              type="button"
              className={`potion-nav-action${favouritesListOpen ? ' is-active' : ''}`}
              style={{ height: 27, fontSize: 12.4 }}
              onClick={() => setFavouritesListOpen((v) => !v)}
            >
              <StarIcon size={13} filled={bookmarks.length > 0} />
              <span className="potion-nav-action-label">Favourites</span>
              <span className="potion-count-badge">{bookmarks.length}</span>
            </button>

            {favouritesListOpen && bookmarks.length > 0 && (
              <div style={{ paddingLeft: 14, display: 'flex', flexDirection: 'column', gap: 1 }}>
                {bookmarks.map((bPath) => {
                  const name =
                    bPath.split(/[\\/]/).pop()?.replace(/\.(md|markdown|txt)$/i, '') || bPath;
                  const isActive = activeView === 'editor' && bPath === activePath;
                  return (
                    <button
                      key={bPath}
                      type="button"
                      className={`potion-nav-action${isActive ? ' is-active' : ''}`}
                      style={{ height: 25, fontSize: 12 }}
                      onClick={() => onOpenNote(bPath)}
                      title={name}
                    >
                      <span
                        className="potion-folder-dot"
                        style={{ background: hashColor(name) }}
                      />
                      <span className="potion-nav-action-label">{name}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              className={`potion-nav-action${recentListOpen ? ' is-active' : ''}`}
              style={{ height: 27, fontSize: 12.4 }}
              onClick={() => setRecentListOpen((v) => !v)}
            >
              <ClockIcon size={13} />
              <span className="potion-nav-action-label">Recent</span>
              <span className="potion-count-badge">{recentFiles.length}</span>
            </button>

            {recentListOpen && recentFiles.length > 0 && (
              <div style={{ paddingLeft: 14, display: 'flex', flexDirection: 'column', gap: 1 }}>
                {recentFiles.map((f) => (
                  <button
                    key={f.path}
                    type="button"
                    className="potion-nav-action"
                    style={{ height: 25, fontSize: 12 }}
                    onClick={() => onOpenNote(f.path)}
                  >
                    <span className="potion-nav-action-label">{f.name}</span>
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              className="potion-nav-action"
              style={{ height: 27, fontSize: 12.4 }}
              onClick={() => onSelectView('all-docs')}
            >
              <FileTextIcon size={13} />
              <span className="potion-nav-action-label">Drafts</span>
              <span className="potion-count-badge">{draftCount}</span>
            </button>

            <button
              type="button"
              className={`potion-nav-action${activeView === 'archived' ? ' is-active' : ''}`}
              style={{ height: 27, fontSize: 12.4 }}
              onClick={() => onSelectView('archived')}
            >
              <ArchiveIcon size={13} />
              <span className="potion-nav-action-label">Archived</span>
              <span className="potion-count-badge">{archivedCount}</span>
            </button>

            <button
              type="button"
              className={`potion-nav-action${activeView === 'deleted' ? ' is-active' : ''}`}
              style={{ height: 27, fontSize: 12.4 }}
              onClick={() => onSelectView('deleted')}
            >
              <TrashIcon size={13} />
              <span className="potion-nav-action-label">Deleted</span>
              <span className="potion-count-badge">{deletedCount}</span>
            </button>
          </div>
        )}

        {/* My Folders (also acts as root drop target to drag items out of folders) */}
        <div
          className={`potion-section-header${dropTarget === '__ROOT__' ? ' is-drop-target' : ''}`}
          style={{ marginTop: 12 }}
          onDragOver={(e) => {
            e.preventDefault();
            if (draggingPath) setDropTarget('__ROOT__');
          }}
          onDragLeave={() => {
            if (dropTarget === '__ROOT__') setDropTarget(null);
          }}
          onDrop={(e) => {
            e.preventDefault();
            const src = e.dataTransfer.getData('text/potion-path') || draggingPath;
            setDraggingPath(null);
            setDropTarget(null);
            if (src) void onMoveEntry(src, null);
          }}
        >
          <span>My Folders</span>
          <button
            type="button"
            className="potion-icon-btn"
            style={{ width: 22, height: 22 }}
            title="New Folder"
            onClick={() => onCreateFolder(null)}
          >
            <PlusIcon size={13} />
          </button>
        </div>

        {tree.length === 0 ? (
          <div className="potion-search-empty" style={{ paddingLeft: 14 }}>
            No items yet. Use + above to start.
          </div>
        ) : (
          renderTree(tree)
        )}

        {draggingPath && (
          <div
            className="potion-root-dropzone"
            onDragOver={(e) => {
              e.preventDefault();
              setDropTarget('__ROOT__');
            }}
            onDrop={(e) => {
              e.preventDefault();
              const src = e.dataTransfer.getData('text/potion-path') || draggingPath;
              setDraggingPath(null);
              setDropTarget(null);
              if (src) void onMoveEntry(src, null);
            }}
          >
            Drop here to move to top level
          </div>
        )}
      </div>

      {/* Single-Line Mini Music Player Card above Settings when switched away from Dashboard */}
      {musicPlayer.engaged && activeView !== 'curation' && (
        <div
          className="potion-mini-music-card"
          onClick={() => onSelectView('curation')}
          title="Return to Dashboard music player"
        >
          <div className="potion-mini-music-art">
            {musicPlayer.coverUrl ? (
              <img src={musicPlayer.coverUrl} alt={musicPlayer.title} />
            ) : (
              <HeadphonesIcon size={13} />
            )}
          </div>
          <div className="potion-mini-music-info">
            <span className="potion-mini-music-title">{musicPlayer.title}</span>
            {musicPlayer.artist && (
              <span className="potion-mini-music-artist">{musicPlayer.artist}</span>
            )}
          </div>
          <div className="potion-mini-music-ctrls">
            {musicPlayer.tracksCount > 1 && (
              <button
                type="button"
                className="potion-mini-timer-icon-btn"
                style={{ width: 22, height: 22 }}
                aria-label="Previous track"
                title="Previous"
                onClick={(e) => {
                  e.stopPropagation();
                  musicPlayer.prevTrack();
                }}
              >
                ‹
              </button>
            )}
            <button
              type="button"
              className="potion-mini-timer-icon-btn"
              style={{ width: 24, height: 24 }}
              aria-label={musicPlayer.playing ? 'Pause music' : 'Play music'}
              title={musicPlayer.playing ? 'Pause' : 'Play'}
              onClick={(e) => {
                e.stopPropagation();
                musicPlayer.togglePlay();
              }}
            >
              {musicPlayer.playing ? (
                <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor">
                  <rect x="6" y="4" width="4" height="16" rx="1" />
                  <rect x="14" y="4" width="4" height="16" rx="1" />
                </svg>
              ) : (
                <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M7 4.5v15l12-7.5-12-7.5Z" />
                </svg>
              )}
            </button>
            {musicPlayer.tracksCount > 1 && (
              <button
                type="button"
                className="potion-mini-timer-icon-btn"
                style={{ width: 22, height: 22 }}
                aria-label="Next track"
                title="Next"
                onClick={(e) => {
                  e.stopPropagation();
                  musicPlayer.nextTrack();
                }}
              >
                ›
              </button>
            )}
            <button
              type="button"
              className="potion-mini-timer-icon-btn"
              style={{ width: 20, height: 20, border: 'none', opacity: 0.65 }}
              aria-label="Stop music"
              title="Close player"
              onClick={(e) => {
                e.stopPropagation();
                musicPlayer.stop();
              }}
            >
              ×
            </button>
          </div>
        </div>
      )}

      {/* Single-Line Mini Focus Timer Card above Settings */}
      {focusTimer.status !== 'idle' && activeView !== 'focus' && (
        <div
          className="potion-mini-timer-card"
          onClick={() => onSelectView('focus')}
          title="Return to Focus Timer"
        >
          <span
            className={`potion-nothing-led${
              focusTimer.status === 'running' ? ' is-blinking' : ' is-lit'
            }`}
          />
          <span className="potion-mini-timer-clock">
            {formatClock(focusTimer.remainingSeconds)}
          </span>
          <button
            type="button"
            className="potion-mini-timer-icon-btn"
            aria-label={focusTimer.status === 'running' ? 'Pause timer' : 'Resume timer'}
            title={focusTimer.status === 'running' ? 'Pause' : 'Resume'}
            onClick={(e) => {
              e.stopPropagation();
              if (focusTimer.status === 'running') focusTimer.pause();
              else focusTimer.startOrResume();
            }}
          >
            {focusTimer.status === 'running' ? (
              <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                <rect x="6" y="4" width="4" height="16" rx="1" />
                <rect x="14" y="4" width="4" height="16" rx="1" />
              </svg>
            ) : (
              <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                <path d="M7 4.5v15l12-7.5-12-7.5Z" />
              </svg>
            )}
          </button>
        </div>
      )}

      {/* Bottom Footer */}
      <div className="potion-sidebar-footer">
        <button type="button" className="potion-nav-action" onClick={onOpenSettings}>
          <SettingsIcon size={14} />
          <span className="potion-nav-action-label">Settings</span>
        </button>
        <button type="button" className="potion-nav-action" onClick={onOpenTour}>
          <HelpCircleIcon size={14} />
          <span className="potion-nav-action-label">Help &amp; Support</span>
        </button>
      </div>

      {contextMenu &&
        createPortal(
          <div
            className="potion-context-backdrop"
            onClick={() => setContextMenu(null)}
            onContextMenu={(e) => {
              e.preventDefault();
              setContextMenu(null);
            }}
          >
            <div
              className="potion-context-menu"
              style={{
                top: Math.min(contextMenu.y, window.innerHeight - 220),
                left: Math.min(contextMenu.x, window.innerWidth - 200),
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {contextMenu.node.type === 'folder' && (
                <>
                  <button
                    type="button"
                    className="potion-menu-item"
                    onClick={() => {
                      const p = contextMenu.node.path;
                      setExpanded((prev) => ({ ...prev, [p]: true }));
                      setContextMenu(null);
                      onCreateNote(p);
                    }}
                  >
                    <FileTextIcon size={13} /> New note here
                  </button>
                  <button
                    type="button"
                    className="potion-menu-item"
                    onClick={() => {
                      const p = contextMenu.node.path;
                      setExpanded((prev) => ({ ...prev, [p]: true }));
                      setContextMenu(null);
                      onCreateFolder(p);
                    }}
                  >
                    <FolderIcon size={13} /> New subfolder
                  </button>
                  <div className="potion-menu-sep" />
                </>
              )}
              {contextMenu.node.type === 'file' && (
                <>
                  <button
                    type="button"
                    className="potion-menu-item"
                    onClick={() => {
                      const p = contextMenu.node.path;
                      setContextMenu(null);
                      onOpenInSplit(p);
                    }}
                  >
                    <SplitPaneIcon size={13} /> Open in Split Pane
                  </button>
                  <button
                    type="button"
                    className="potion-menu-item"
                    onClick={() => {
                      onToggleBookmark(contextMenu.node.path);
                      setContextMenu(null);
                    }}
                  >
                    <StarIcon size={13} filled={bookmarks.includes(contextMenu.node.path)} />
                    {bookmarks.includes(contextMenu.node.path)
                      ? 'Remove from Favourites'
                      : 'Add to Favourites'}
                  </button>
                </>
              )}
              {!(
                contextMenu.node.type === 'folder' &&
                isPermanentJournalFolder(
                  contextMenu.node.name,
                  contextMenu.node.relPath,
                  activeSpace.folderName
                )
              ) && (
                <button
                  type="button"
                  className="potion-menu-item"
                  onClick={() => startRename(contextMenu.node)}
                >
                  Rename
                </button>
              )}
              <button
                type="button"
                className="potion-menu-item"
                onClick={() => {
                  onRevealInExplorer(contextMenu.node.path);
                  setContextMenu(null);
                }}
              >
                Show in Explorer
              </button>
              {!(
                contextMenu.node.type === 'folder' &&
                isPermanentJournalFolder(
                  contextMenu.node.name,
                  contextMenu.node.relPath,
                  activeSpace.folderName
                )
              ) && (
                <>
                  <div className="potion-menu-sep" />
                  <button
                    type="button"
                    className="potion-menu-item"
                    onClick={() => {
                      const p = contextMenu.node.path;
                      setContextMenu(null);
                      void onArchiveEntry(p);
                    }}
                  >
                    <ArchiveIcon size={13} /> Archive
                  </button>
                  <button
                    type="button"
                    className="potion-menu-item is-danger"
                    onClick={() => {
                      const p = contextMenu.node.path;
                      setContextMenu(null);
                      void onDeleteEntry(p);
                    }}
                  >
                    <TrashIcon size={13} /> Move to Deleted
                  </button>
                </>
              )}
            </div>
          </div>,
          document.body
        )}
    </aside>
  );
};
