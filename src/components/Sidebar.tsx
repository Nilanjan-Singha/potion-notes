import React, { useMemo, useState } from 'react';
import type { OutlineItem, SearchResult, VaultNode } from '../types';
import {
  BookmarkIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ChevronsUpDownIcon,
  CollapseIcon,
  FileTextIcon,
  FolderIcon,
  HelpCircleIcon,
  NewFolderIcon,
  NewNoteIcon,
  OutlineIcon,
  SearchIcon,
  SettingsIcon,
  SortIcon,
  TargetIcon,
} from './Icons';

interface SidebarProps {
  width: number;
  vaultName: string;
  panel: 'search' | 'bookmarks';
  tree: VaultNode[];
  activePath: string | null;
  bookmarks: string[];
  outline: OutlineItem[];
  searchQuery: string;
  caseSensitive: boolean;
  searchResults: SearchResult[];
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  onSearchQueryChange: (q: string) => void;
  onToggleCaseSensitive: () => void;
  onOpenNote: (filePath: string) => void;
  onCreateNote: (folderPath?: string | null) => void;
  onCreateFolder: (parentPath?: string | null) => void;
  onRenameEntry: (targetPath: string, newName: string) => Promise<void>;
  onDeleteEntry: (targetPath: string) => Promise<void>;
  onToggleBookmark: (filePath: string) => void;
  onRevealInExplorer: (targetPath: string) => void;
  onChooseVault: () => void;
  onOpenTour: () => void;
  onOpenSettings: () => void;
  onJumpToHeading: (index: number) => void;
}

type SortMode = 'az' | 'za' | 'recent';

function sortNodes(nodes: VaultNode[], mode: SortMode): VaultNode[] {
  const folders = nodes.filter((n) => n.type === 'folder');
  const files = nodes.filter((n) => n.type === 'file');

  const cmpName = (a: VaultNode, b: VaultNode) =>
    a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });

  if (mode === 'za') {
    folders.sort((a, b) => cmpName(b, a));
    files.sort((a, b) => cmpName(b, a));
  } else if (mode === 'recent') {
    folders.sort(cmpName);
    files.sort((a, b) => (b.type === 'file' ? b.mtimeMs : 0) - (a.type === 'file' ? a.mtimeMs : 0));
  } else {
    folders.sort(cmpName);
    files.sort(cmpName);
  }

  return [
    ...folders.map((f) =>
      f.type === 'folder' ? { ...f, children: sortNodes(f.children, mode) } : f
    ),
    ...files,
  ];
}

export const Sidebar: React.FC<SidebarProps> = ({
  width,
  vaultName,
  panel,
  tree,
  activePath,
  bookmarks,
  outline,
  searchQuery,
  caseSensitive,
  searchResults,
  searchInputRef,
  onSearchQueryChange,
  onToggleCaseSensitive,
  onOpenNote,
  onCreateNote,
  onCreateFolder,
  onRenameEntry,
  onDeleteEntry,
  onToggleBookmark,
  onRevealInExplorer,
  onChooseVault,
  onOpenTour,
  onOpenSettings,
  onJumpToHeading,
}) => {
  const [explorerTab, setExplorerTab] = useState<'files' | 'outline'>('files');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [sortMode, setSortMode] = useState<SortMode>('az');
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    node: VaultNode;
  } | null>(null);

  const sortedTree = useMemo(() => sortNodes(tree, sortMode), [tree, sortMode]);

  const toggleFolder = (folderPath: string) => {
    setExpanded((prev) => ({ ...prev, [folderPath]: !prev[folderPath] }));
  };

  const collapseAll = () => {
    setExpanded({});
  };

  const revealActive = () => {
    if (!activePath) return;
    const next: Record<string, boolean> = { ...expanded };
    const expandParents = (nodes: VaultNode[]): boolean => {
      for (const node of nodes) {
        if (node.path === activePath) return true;
        if (node.type === 'folder' && expandParents(node.children)) {
          next[node.path] = true;
          return true;
        }
      }
      return false;
    };
    expandParents(tree);
    setExpanded(next);
  };

  const cycleSort = () => {
    setSortMode((prev) => (prev === 'az' ? 'za' : prev === 'za' ? 'recent' : 'az'));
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
      // ignore invalid rename
    }
  };

  const renderTree = (nodes: VaultNode[], depth = 0): React.ReactNode => {
    return nodes.map((node) => {
      const isRenaming = renamingPath === node.path;
      const padLeft = 8 + depth * 14;

      if (node.type === 'folder') {
        const isOpen = !!expanded[node.path];
        return (
          <React.Fragment key={node.path}>
            <div
              className="potion-tree-row"
              style={{ paddingLeft: padLeft }}
              onClick={() => toggleFolder(node.path)}
              onContextMenu={(e) => {
                e.preventDefault();
                setContextMenu({ x: e.clientX, y: e.clientY, node });
              }}
            >
              <span className="potion-tree-chevron">
                {isOpen ? <ChevronDownIcon size={12} /> : <ChevronRightIcon size={12} />}
              </span>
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

      const isActive = node.path === activePath;
      return (
        <div
          key={node.path}
          className={`potion-tree-row${isActive ? ' is-active' : ''}`}
          style={{ paddingLeft: padLeft + 14 }}
          onClick={() => onOpenNote(node.path)}
          onContextMenu={(e) => {
            e.preventDefault();
            setContextMenu({ x: e.clientX, y: e.clientY, node });
          }}
          title={node.relPath}
        >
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
      onClick={() => contextMenu && setContextMenu(null)}
    >
      {/* Top Search or Bookmarks Section (matches reference screenshot) */}
      <div className="potion-search-pane">
        {panel === 'search' ? (
          <>
            <div className="potion-search-box">
              <SearchIcon size={14} className="potion-muted-icon" />
              <input
                ref={searchInputRef}
                type="text"
                className="potion-search-input"
                placeholder="Search..."
                value={searchQuery}
                onChange={(e) => onSearchQueryChange(e.target.value)}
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
            {searchQuery.trim() ? (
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
            ) : (
              <div className="potion-search-empty">Search across all local notes.</div>
            )}
          </>
        ) : (
          <div className="potion-search-results" style={{ marginTop: 0 }}>
            {bookmarks.length === 0 ? (
              <div className="potion-search-empty">
                No bookmarks yet. Click the bookmark icon on any note to pin it here.
              </div>
            ) : (
              bookmarks.map((bPath) => {
                const name = bPath.split(/[\\/]/).pop()?.replace(/\.md$/i, '') || bPath;
                return (
                  <button
                    key={bPath}
                    type="button"
                    className="potion-search-item"
                    onClick={() => onOpenNote(bPath)}
                  >
                    <span className="potion-search-item-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <BookmarkIcon size={12} filled />
                      {name}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Explorer Mode Switcher (Folder vs Outline) */}
      <div className="potion-explorer-tabs">
        <button
          type="button"
          className={`potion-icon-btn${explorerTab === 'files' ? ' is-active' : ''}`}
          title="Files"
          onClick={() => setExplorerTab('files')}
        >
          <FolderIcon size={15} />
        </button>
        <button
          type="button"
          className={`potion-icon-btn${explorerTab === 'outline' ? ' is-active' : ''}`}
          title="Note Outline"
          onClick={() => setExplorerTab('outline')}
        >
          <OutlineIcon size={15} />
        </button>
      </div>

      {explorerTab === 'files' ? (
        <>
          <div className="potion-explorer-actions">
            <button
              type="button"
              className="potion-icon-btn"
              title="New Note (Ctrl+N)"
              onClick={() => onCreateNote(null)}
            >
              <NewNoteIcon size={15} />
            </button>
            <button
              type="button"
              className="potion-icon-btn"
              title="New Folder"
              onClick={() => onCreateFolder(null)}
            >
              <NewFolderIcon size={15} />
            </button>
            <button
              type="button"
              className="potion-icon-btn"
              title={`Sort: ${sortMode === 'az' ? 'A → Z' : sortMode === 'za' ? 'Z → A' : 'Recently Modified'}`}
              onClick={cycleSort}
            >
              <SortIcon size={15} />
            </button>
            <button
              type="button"
              className="potion-icon-btn"
              title="Reveal Active Note"
              onClick={revealActive}
            >
              <TargetIcon size={15} />
            </button>
            <button
              type="button"
              className="potion-icon-btn"
              title="Collapse All Folders"
              onClick={collapseAll}
            >
              <CollapseIcon size={15} />
            </button>
          </div>

          <div className="potion-tree-scroll">
            {sortedTree.length === 0 ? (
              <div className="potion-search-empty" style={{ padding: '12px 10px' }}>
                This folder is empty. Click the new note icon above to begin.
              </div>
            ) : (
              renderTree(sortedTree)
            )}
          </div>
        </>
      ) : (
        <div className="potion-tree-scroll" style={{ paddingTop: 6 }}>
          {outline.length === 0 ? (
            <div className="potion-search-empty" style={{ padding: '10px 8px' }}>
              No headings in this note yet.
            </div>
          ) : (
            <div className="potion-outline-list">
              {outline.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="potion-outline-item"
                  style={{ paddingLeft: 8 + (item.level - 1) * 12 }}
                  onClick={() => onJumpToHeading(item.index)}
                >
                  {item.text}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Bottom Vault Switcher + Help + Settings Footer */}
      <div className="potion-sidebar-footer">
        <button
          type="button"
          className="potion-vault-btn"
          title="Switch Local Vault Folder"
          onClick={onChooseVault}
        >
          <ChevronsUpDownIcon size={13} />
          <span className="potion-vault-name">{vaultName || 'Choose Vault'}</span>
        </button>

        <div className="potion-footer-actions">
          <button
            type="button"
            className="potion-icon-btn"
            title="Quick Tour & Shortcuts"
            onClick={onOpenTour}
          >
            <HelpCircleIcon size={15} />
          </button>
          <button
            type="button"
            className="potion-icon-btn"
            title="Appearance & Settings"
            onClick={onOpenSettings}
          >
            <SettingsIcon size={15} />
          </button>
        </div>
      </div>

      {/* Right-click Context Menu */}
      {contextMenu && (
        <div
          className="potion-context-menu"
          style={{ top: contextMenu.y, left: contextMenu.x }}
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
            <button
              type="button"
              className="potion-menu-item"
              onClick={() => {
                onToggleBookmark(contextMenu.node.path);
                setContextMenu(null);
              }}
            >
              <BookmarkIcon size={13} filled={bookmarks.includes(contextMenu.node.path)} />
              {bookmarks.includes(contextMenu.node.path) ? 'Remove bookmark' : 'Bookmark note'}
            </button>
          )}
          <button
            type="button"
            className="potion-menu-item"
            onClick={() => startRename(contextMenu.node)}
          >
            Rename
          </button>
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
          <div className="potion-menu-sep" />
          <button
            type="button"
            className="potion-menu-item is-danger"
            onClick={() => {
              const p = contextMenu.node.path;
              setContextMenu(null);
              void onDeleteEntry(p);
            }}
          >
            Delete
          </button>
        </div>
      )}
    </aside>
  );
};
