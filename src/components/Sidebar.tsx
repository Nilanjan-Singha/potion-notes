import React, { useMemo, useState } from 'react';
import type { PotionSpace, SearchResult, VaultFileNode, VaultNode } from '../types';
import {
  ChevronDownIcon,
  ChevronRightIcon,
  ChevronsUpDownIcon,
  ClockIcon,
  FileTextIcon,
  FolderIcon,
  HelpCircleIcon,
  PlusCircleIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  StarIcon,
  TrashIcon,
} from './Icons';

interface SidebarProps {
  width: number;
  vaultName: string;
  spaces: PotionSpace[];
  activeSpace: PotionSpace;
  tree: VaultNode[];
  activePath: string | null;
  bookmarks: string[];
  searchOpen: boolean;
  recentOpen: boolean;
  searchQuery: string;
  caseSensitive: boolean;
  searchResults: SearchResult[];
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  onSelectSpace: (spaceId: string) => void;
  onCreateSpace: (name: string) => Promise<void>;
  onToggleSearch: () => void;
  onToggleRecent: () => void;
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
  tree,
  activePath,
  bookmarks,
  searchOpen,
  recentOpen,
  searchQuery,
  caseSensitive,
  searchResults,
  searchInputRef,
  onSelectSpace,
  onCreateSpace,
  onToggleSearch,
  onToggleRecent,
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
}) => {
  // Auto-expand top-level folders initially so the hierarchy looks rich immediately
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [spaceMenuOpen, setSpaceMenuOpen] = useState(false);
  const [creatingSpace, setCreatingSpace] = useState(false);
  const [newSpaceName, setNewSpaceName] = useState('');
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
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

  const isFolderOpen = (node: VaultNode) => {
    return !!expanded[node.path];
  };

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
      // ignore invalid rename
    }
  };

  const renderTree = (nodes: VaultNode[], depth = 0): React.ReactNode => {
    return nodes.map((node) => {
      const isRenaming = renamingPath === node.path;
      const padLeft = 8 + depth * 13;

      if (node.type === 'folder') {
        const isOpen = isFolderOpen(node);
        return (
          <React.Fragment key={node.path}>
            <div
              className="potion-tree-row"
              style={{ paddingLeft: padLeft }}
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
                <span
                  className="potion-folder-dot"
                  style={{ background: hashColor(node.name) }}
                />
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

      const isActive = node.path === activePath;
      return (
        <div
          key={node.path}
          className={`potion-tree-row${isActive ? ' is-active' : ''}`}
          style={{ paddingLeft: padLeft + 13 }}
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

      {/* Top Quick Actions (exact reference layout with keyboard hints) */}
      <div className="potion-nav-block">
        <button
          type="button"
          className="potion-nav-action"
          onClick={() => onCreateNote(null)}
        >
          <PlusCircleIcon size={14} />
          <span className="potion-nav-action-label">New Note</span>
          <span className="potion-kbd">Ctrl N</span>
        </button>

        <button
          type="button"
          className={`potion-nav-action${searchOpen ? ' is-active' : ''}`}
          onClick={onToggleSearch}
        >
          <SearchIcon size={14} />
          <span className="potion-nav-action-label">Search</span>
          <span className="potion-kbd">Ctrl F</span>
        </button>

        <button
          type="button"
          className={`potion-nav-action${recentOpen ? ' is-active' : ''}`}
          onClick={onToggleRecent}
        >
          <ClockIcon size={14} />
          <span className="potion-nav-action-label">Recent</span>
          <span className="potion-kbd">Ctrl R</span>
        </button>
      </div>

      {/* Expandable Inline Search */}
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

      {/* Expandable Recent Notes */}
      {recentOpen && (
        <div className="potion-search-inline">
          <div className="potion-search-results" style={{ marginTop: 0 }}>
            {recentFiles.length === 0 ? (
              <div className="potion-search-empty">No recent notes yet.</div>
            ) : (
              recentFiles.map((f) => (
                <button
                  key={f.path}
                  type="button"
                  className="potion-search-item"
                  onClick={() => onOpenNote(f.path)}
                >
                  <span className="potion-search-item-title">{f.name}</span>
                  <span className="potion-search-item-snippet">{f.relPath}</span>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* Drafts & Deleted Quick Counters */}
      <div className="potion-nav-block" style={{ paddingTop: 2 }}>
        <button
          type="button"
          className="potion-nav-action"
          onClick={() => {
            const draft = allFiles.find((f) => /draft/i.test(f.relPath));
            if (draft) onOpenNote(draft.path);
            else onCreateNote(null);
          }}
        >
          <FileTextIcon size={14} />
          <span className="potion-nav-action-label">
            Drafts <span className="potion-count-badge">{draftCount}</span>
          </span>
        </button>

        <button
          type="button"
          className="potion-nav-action"
          title="Deleted files are moved safely to your system Recycle Bin"
          onClick={onChooseVault}
        >
          <TrashIcon size={14} />
          <span className="potion-nav-action-label">
            Deleted <span className="potion-count-badge">0</span>
          </span>
        </button>
      </div>

      <div className="potion-sidebar-divider" />

      {/* Scrollable Favourites + My Folders */}
      <div className="potion-sidebar-scroll">
        {/* Favourites Section */}
        <div className="potion-section-header">
          <span>Favourites</span>
        </div>

        {bookmarks.length === 0 ? (
          <div className="potion-search-empty" style={{ paddingLeft: 14 }}>
            Star any note to pin it here.
          </div>
        ) : (
          bookmarks.map((bPath) => {
            const name = bPath.split(/[\\/]/).pop()?.replace(/\.(md|markdown|txt)$/i, '') || bPath;
            const isActive = bPath === activePath;
            return (
              <div
                key={bPath}
                className={`potion-tree-row${isActive ? ' is-active' : ''}`}
                style={{ paddingLeft: 14 }}
                onClick={() => onOpenNote(bPath)}
                title={name}
              >
                <span className="potion-folder-dot" style={{ background: hashColor(name) }} />
                <span className="potion-tree-label">{name}</span>
              </div>
            );
          })
        )}

        {/* My Folders Section */}
        <div className="potion-section-header" style={{ marginTop: 12 }}>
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
            Empty vault. Click New Note above.
          </div>
        ) : (
          renderTree(tree)
        )}
      </div>

      {/* Bottom Footer (Settings + Help & Support + Vault Switcher) */}
      <div className="potion-sidebar-footer">
        <button type="button" className="potion-nav-action" onClick={onOpenSettings}>
          <SettingsIcon size={14} />
          <span className="potion-nav-action-label">Settings</span>
        </button>
        <button type="button" className="potion-nav-action" onClick={onOpenTour}>
          <HelpCircleIcon size={14} />
          <span className="potion-nav-action-label">Help &amp; Support</span>
        </button>
        <button
          type="button"
          className="potion-vault-chip"
          title="Switch Local Notes Folder"
          onClick={onChooseVault}
        >
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {vaultName || 'Choose Vault'}
          </span>
          <ChevronsUpDownIcon size={12} />
        </button>
      </div>

      {/* Context Menu */}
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
              <StarIcon size={13} filled={bookmarks.includes(contextMenu.node.path)} />
              {bookmarks.includes(contextMenu.node.path)
                ? 'Remove from Favourites'
                : 'Add to Favourites'}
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
